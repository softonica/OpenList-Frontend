import test, { beforeEach } from "node:test"
import assert from "node:assert/strict"
import { JSDOM } from "jsdom"
import {
  DRAG_CLICK_TTL_MS,
  attachDragResetListeners,
  beginDrag,
  endDrag,
  isDragActive,
  isDragClick,
  resetDrag,
} from "./drag-selection-state.ts"

beforeEach(() => {
  resetDrag()
})

test("beginDrag marks drag active and isDragClick returns true for mouse click", () => {
  beginDrag()
  assert.equal(isDragActive(), true)
  assert.equal(isDragClick({ detail: 1 }, 1000), true)
})

test("endDrag clears active flag and keeps TTL of 300ms for immediate synthetic click", () => {
  beginDrag()
  endDrag(1000)
  assert.equal(isDragActive(), false)
  assert.equal(isDragClick({ detail: 1 }, 1000 + DRAG_CLICK_TTL_MS - 1), true)
  assert.equal(isDragClick({ detail: 1 }, 1000 + DRAG_CLICK_TTL_MS), false)
})

test("endDrag without beginDrag does not swallow normal clicks", () => {
  endDrag(1000)
  assert.equal(isDragActive(), false)
  assert.equal(isDragClick({ detail: 1 }, 1010), false)
})

test("keyboard click (detail === 0) and touch tap are never swallowed", () => {
  beginDrag()
  assert.equal(isDragClick({ detail: 0 }, 1000), false)
  assert.equal(isDragClick({ detail: 1, pointerType: "touch" }, 1000), false)
  assert.equal(isDragClick({ detail: 1, type: "touchend" }, 1000), false)
})

test("resetDrag clears both active flag and TTL window", () => {
  beginDrag()
  endDrag(1000)
  resetDrag()
  assert.equal(isDragActive(), false)
  assert.equal(isDragClick({ detail: 1 }, 1050), false)
})

test("attachDragResetListeners invokes onEnd/onCancel on mouseup, pointercancel, touchend, touchcancel, blur, visibilitychange and removes them on cleanup", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  const { window } = dom
  const { document } = window
  let ends = 0
  let cancels = 0
  const cleanup = attachDragResetListeners(document, window, {
    onEnd: () => ends++,
    onCancel: () => cancels++,
  })

  document.dispatchEvent(new window.Event("mouseup"))
  assert.equal(ends, 1)
  assert.equal(cancels, 0)

  document.dispatchEvent(new window.Event("touchend"))
  assert.equal(ends, 2)
  assert.equal(cancels, 0)

  document.dispatchEvent(new window.Event("pointercancel"))
  assert.equal(ends, 3)
  assert.equal(cancels, 1)

  document.dispatchEvent(new window.Event("touchcancel"))
  assert.equal(ends, 4)
  assert.equal(cancels, 2)

  window.dispatchEvent(new window.Event("blur"))
  assert.equal(ends, 5)
  assert.equal(cancels, 3)

  Object.defineProperty(document, "hidden", { configurable: true, value: true })
  document.dispatchEvent(new window.Event("visibilitychange"))
  assert.equal(ends, 6)
  assert.equal(cancels, 4)

  cleanup()
  document.dispatchEvent(new window.Event("mouseup"))
  window.dispatchEvent(new window.Event("blur"))
  assert.equal(ends, 6)
  assert.equal(cancels, 4)
})

test("attachDragResetListeners ignores visibilitychange while visible but reacts to visibilityState hidden", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>")
  const { window } = dom
  const { document } = window
  let ends = 0
  let cancels = 0
  const cleanup = attachDragResetListeners(document, window, {
    onEnd: () => ends++,
    onCancel: () => cancels++,
  })

  // Fully visible page (hidden === false, visibilityState === "visible"):
  // switching back from another tab must not end or cancel anything.
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: false,
  })
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "visible",
  })
  document.dispatchEvent(new window.Event("visibilitychange"))
  assert.equal(ends, 0)
  assert.equal(cancels, 0)

  // Some browsers report hidden === false with visibilityState "hidden":
  // the drag must still be ended and canceled.
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "hidden",
  })
  document.dispatchEvent(new window.Event("visibilitychange"))
  assert.equal(ends, 1)
  assert.equal(cancels, 1)

  cleanup()
})

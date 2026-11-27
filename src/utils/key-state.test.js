import test, { beforeEach } from "node:test"
import assert from "node:assert/strict"
import { clearAllKeys, keyPressed, pressKey, releaseKey } from "./key-state.ts"

beforeEach(() => {
  clearAllKeys()
})

test("pressKey and releaseKey manage keyPressed entries", () => {
  pressKey("Shift")
  assert.equal(keyPressed["Shift"], true)
  releaseKey("Shift")
  assert.equal("Shift" in keyPressed, false)
})

test("clearAllKeys clears all stuck keys", () => {
  pressKey("Shift")
  pressKey("Control")
  clearAllKeys()
  assert.deepEqual(keyPressed, {})
})

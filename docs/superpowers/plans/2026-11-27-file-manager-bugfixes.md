# File Manager Bugfixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all six categories of file-manager UI, selection, context-menu, history, modal, keyboard-state, and SolidJS reactivity bugs in `web/`, backed by unit/DOM regression tests, lint/build passes, Chrome smoke verification, and workspace documentation.

**Architecture:** Extract pure, framework-free state helpers (`drag-selection-state.ts`, `history-snapshot.ts`, `request-sequence.ts`, `key-state.ts`, `single-flight.ts`) so core invariants can be verified under `node --experimental-strip-types --test` (plus `jsdom` for DOM listeners), then wire them into the existing SolidJS stores, hooks, and components with minimal, targeted edits. Keep all dependencies untouched (no `node_modules` patches or upgrades).

**Tech Stack:** SolidJS 1.9, TypeScript 5.9, Hope UI, `@viselect/vanilla`, `solid-contextmenu`, `qrcode`, `aplayer`, Node `node:test` + `jsdom`, Vite 8, pnpm.

**Spec:** `web/docs/superpowers/specs/2026-11-27-file-manager-bugfixes-design.md`

## Global Constraints

- Changes are scoped strictly to `web/` (plus mandatory workspace log in root `CATATAN.md` and `web/CHANGELOG.md`).
- No `node_modules` patches and no added or upgraded dependencies.
- No server/API contract changes and no large architectural refactors.
- SolidJS rules: never write signals inside `createMemo` or pure reader functions; register `onCleanup` for all listeners, timers, and async effects.
- Existing intentional behaviors preserved: `disable_while_checked` mode, shortcuts when enabled, successful batch rename flow, right-click `selectIndex(index, true, true)`.
- Tests use `node --experimental-strip-types --test` with explicit test file list in `web/package.json` `scripts.test`.
- Verification gates: `pnpm test`, `pnpm lint` (`tsc --noEmit` + `eslint . --quiet`), `pnpm build`, and Chrome smoke check.
- Code identifiers/comments in English; documentation (`CATATAN.md`, `web/CHANGELOG.md`) in Bahasa Indonesia.

## Review Focus

1. **Normal single-click `mouseup` before `click`:** A regular click fires `mouseup` before `click`; if `endDrag()` stamped `endedAt` when no drag was active, every normal item click would be swallowed for 300 ms — pinned in `drag-selection-state.test.js` ("endDrag without beginDrag does not swallow normal clicks").
2. **Keyboard activation (`Enter` / `Space`) and touch taps right after drag:** A synthetic or keyboard click has `detail === 0` and a touch tap has `pointerType === "touch"`; neither may be swallowed even within 300 ms of a drag — pinned in `drag-selection-state.test.js`.
3. **LRU cache eviction vs. recency refresh & non-mutating snapshot restore:** Accessing an existing history key must refresh its recency so frequently revisited folders are not evicted before older idle entries, and mutating restored `objStore.objs` must not mutate the cached snapshot — pinned in `history-snapshot.test.js`.
4. **`recoverHistory` superseded mid-flight & cleared before first `await`:** Calling `cancelRecovery()` or starting a newer `recoverHistory()` must abort any prior recovery before `setGlobalPage` / `ObjStore.setState` and across both `await` boundaries — pinned in `request-sequence.test.js`.
5. **`fetchJobs` rejection inside `createSingleFlight`:** If a `/task/:type/undone` batch throws, the in-flight guard must still reset in `finally` so subsequent 3s polling ticks are not permanently deadlocked — pinned in `single-flight.test.js`.

---

### Task 1: Pure Drag-Selection State & DOM Reset Listeners

**Files:**

- Create: `web/src/utils/drag-selection-state.ts`
- Test: `web/src/utils/drag-selection-state.test.js`

**Interfaces:**

- Consumes: none (leaf module)
- Produces (`web/src/utils/drag-selection-state.ts`):
  - `export const DRAG_CLICK_TTL_MS = 300`
  - `export function beginDrag(): void`
  - `export function endDrag(now?: number): void`
  - `export function resetDrag(): void`
  - `export function isDragActive(): boolean`
  - `export function isDragClick(event?: { detail?: number; pointerType?: string; type?: string }, now?: number): boolean`
  - `export function attachDragResetListeners(doc: Document, win: Window, handlers: { onEnd: () => void; onCancel: () => void }): () => void`

- [ ] **Step 1: Write the failing test in `web/src/utils/drag-selection-state.test.js`**

```js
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test src/utils/drag-selection-state.test.js` (workdir: `web/`)
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `./drag-selection-state.ts`.

- [ ] **Step 3: Implement `web/src/utils/drag-selection-state.ts`**

- Keep module state `let active = false` and `let endedAt = 0`.
- `endDrag(now = Date.now())`: only sets `endedAt = now` when `active` was `true`, then sets `active = false`.
- `isDragClick(event, now = Date.now())`: returns `false` if `event?.detail === 0` or `event?.pointerType === "touch"` or `event?.type?.startsWith("touch")`; returns `true` if `active` or `(endedAt > 0 && now - endedAt < DRAG_CLICK_TTL_MS)`.
- `attachDragResetListeners(doc, win, { onEnd, onCancel })`: attaches capture listeners on `doc` for `mouseup` (`onEnd`), `touchend` (`onEnd`), `pointercancel` (`onEnd(); onCancel()`), `touchcancel` (`onEnd(); onCancel()`), `visibilitychange` (when `doc.hidden || doc.visibilityState === "hidden"`, `onEnd(); onCancel()`), and on `win` for `blur` (`onEnd(); onCancel()`). Returns a cleanup function that removes all six listeners with matching capture flags.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --experimental-strip-types --test src/utils/drag-selection-state.test.js` (workdir: `web/`)
Expected: PASS (6/6 tests).

---

### Task 2: Wire Drag-Selection State into `helper.ts` and Item Components

**Files:**

- Modify: `web/src/pages/home/folder/helper.ts`
- Modify: `web/src/pages/home/folder/ListItem.tsx:56,95,141`
- Modify: `web/src/pages/home/folder/GridItem.tsx:28,67,95`
- Modify: `web/src/pages/home/folder/ImageItem.tsx:24,97`

**Interfaces:**

- Consumes: `beginDrag`, `endDrag`, `resetDrag`, `isDragActive`, `isDragClick`, `attachDragResetListeners` from `~/utils/drag-selection-state`
- Produces (`web/src/pages/home/folder/helper.ts`):
  - `isDragSelection: (e?: MouseEvent) => boolean`
  - `registerSelectContainer: (el?: HTMLElement | (() => HTMLElement | undefined)) => void`

- [ ] **Step 1: Update `web/src/pages/home/folder/helper.ts`**

- Replace module `let dragSelecting = false` with imports from `~/utils/drag-selection-state`.
- Update `saveSelectionCache` to call `resetDrag()`.
- Update `isDragSelection = (e?: MouseEvent) => isDragClick(e)`.
- Update `registerSelectContainer(el?: HTMLElement | (() => HTMLElement | undefined))`:
  - Resolve `const container = typeof el === "function" ? el() : el` (fallback `document.querySelector(".viselect-container")`).
  - In non-mouse mode (`!isMouseSupported()`): store `area = container ?? document.querySelector(".viselect-container")` once per effect, attach `area?.addEventListener("mousedown", saveSelectionCache)` and `attachDragResetListeners(document, window, { onEnd: () => endDrag(), onCancel: () => endDrag() })`, and remove both in `onCleanup` (plus `resetDrag()`).
  - In mouse mode:
    - `selection.on("start", ({ event }) => { const ev = event as MouseEvent; if (ev.type === "mousemove") { beginDrag(); clearSelectionCache(); } ... })`
    - `selection.on("stop", () => { endDrag() })`
    - Attach `attachDragResetListeners(document, window, { onEnd: () => endDrag(), onCancel: () => selection.cancel() })`.
    - Also attach bubble-phase `window.addEventListener("mouseup", onWindowMouseUp)` that checks `if (isDragActive()) { endDrag(); selection.cancel(); }` as a fallback if `@viselect` missed `mouseup`.
    - In `onCleanup`: invoke listener cleanups, `selection.cancel()`, `selection.destroy()`, `resetDrag()`.

- [ ] **Step 2: Update `ListItem.tsx`, `GridItem.tsx`, and `ImageItem.tsx`**

- Pass `e` to every `isDragSelection(e)` call:
  - `ListItem.tsx` lines 95 and 141
  - `GridItem.tsx` lines 67 and 95
  - `ImageItem.tsx` line 97
- Keep `e.preventDefault()` on the first line of the item `on:click` handlers.

- [ ] **Step 3: Verify TypeScript & ESLint**

Run: `pnpm lint` (workdir: `web/`)
Expected: PASS with 0 errors.

---

### Task 3: Pure History Snapshot (Sanitization + LRU) & Request Sequence Helpers

**Files:**

- Create: `web/src/utils/history-snapshot.ts`
- Create: `web/src/utils/request-sequence.ts`
- Test: `web/src/utils/history-snapshot.test.js`
- Test: `web/src/utils/request-sequence.test.js`

**Interfaces:**

- Consumes: none
- Produces (`web/src/utils/history-snapshot.ts`):
  - `export const MAX_HISTORY_ENTRIES = 30`
  - `export interface SanitizableObjStore { err: string; state: number; objs: Array<{ selected?: boolean }> }`
  - `export function sanitizeHistoryObj<T extends SanitizableObjStore>(raw: T, fetchingMoreState: number, folderState: number): T`
  - `export function getLruHistory<V>(map: Map<string, V>, key: string): V | undefined`
  - `export function setLruHistory<V>(map: Map<string, V>, key: string, value: V, maxEntries?: number): void`
- Produces (`web/src/utils/request-sequence.ts`):
  - `export function createRequestSequence(): { next(): number; cancel(): number; current(): number; isCurrent(token: number): boolean }`

- [ ] **Step 1: Write the failing tests in `web/src/utils/history-snapshot.test.js` and `web/src/utils/request-sequence.test.js`**

`web/src/utils/history-snapshot.test.js`:

```js
import test from "node:test"
import assert from "node:assert/strict"
import {
  MAX_HISTORY_ENTRIES,
  getLruHistory,
  sanitizeHistoryObj,
  setLruHistory,
} from "./history-snapshot.ts"

test("sanitizeHistoryObj clears err, resets selected flags, normalizes FetchingMore to Folder, and deep-clones", () => {
  const source = {
    err: "network error",
    state: 3, // FetchingMore
    objs: [
      { name: "a.txt", selected: true },
      { name: "b.txt", selected: false },
    ],
  }
  const clean = sanitizeHistoryObj(source, 3, 4)
  assert.equal(clean.err, "")
  assert.equal(clean.state, 4)
  assert.deepEqual(
    clean.objs.map((o) => o.selected),
    [false, false],
  )
  // Mutating clean must not mutate source
  clean.objs[0].selected = true
  assert.equal(source.objs[0].selected, true)
})

test("setLruHistory evicts oldest entry beyond maxEntries and getLruHistory refreshes recency", () => {
  assert.equal(MAX_HISTORY_ENTRIES, 30)
  const map = new Map()
  setLruHistory(map, "a", 1, 3)
  setLruHistory(map, "b", 2, 3)
  setLruHistory(map, "c", 3, 3)
  // Refresh "a" so "b" becomes least recently used
  assert.equal(getLruHistory(map, "a"), 1)
  setLruHistory(map, "d", 4, 3)

  assert.equal(map.has("a"), true)
  assert.equal(map.has("b"), false)
  assert.equal(map.has("c"), true)
  assert.equal(map.has("d"), true)
})
```

`web/src/utils/request-sequence.test.js`:

```js
import test from "node:test"
import assert from "node:assert/strict"
import { createRequestSequence } from "./request-sequence.ts"

test("next issues monotonically increasing tokens and invalidates prior tokens", () => {
  const seq = createRequestSequence()
  const t1 = seq.next()
  assert.equal(seq.isCurrent(t1), true)
  const t2 = seq.next()
  assert.equal(seq.isCurrent(t1), false)
  assert.equal(seq.isCurrent(t2), true)
})

test("cancel invalidates the current in-flight token", () => {
  const seq = createRequestSequence()
  const t1 = seq.next()
  seq.cancel()
  assert.equal(seq.isCurrent(t1), false)
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --experimental-strip-types --test src/utils/history-snapshot.test.js src/utils/request-sequence.test.js` (workdir: `web/`)
Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement `web/src/utils/history-snapshot.ts` and `web/src/utils/request-sequence.ts`**

- `sanitizeHistoryObj`: `JSON.parse(JSON.stringify(raw))`, set `cloned.err = ""`, `if (cloned.state === fetchingMoreState) cloned.state = folderState`, and for each item in `cloned.objs` (if array) set `item.selected = false`.
- `getLruHistory(map, key)`: if `!map.has(key)` return `undefined`; delete and re-set `(key, val)` so it becomes most-recently-used; return `val`.
- `setLruHistory(map, key, value, maxEntries = MAX_HISTORY_ENTRIES)`: if `map.has(key)` delete first; `map.set(key, value)`; while `map.size > maxEntries`, delete `map.keys().next().value`.
- `createRequestSequence`: internal `let seq = 0`; `next: () => ++seq`, `cancel: () => ++seq`, `current: () => seq`, `isCurrent: (token) => token === seq`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test src/utils/history-snapshot.test.js src/utils/request-sequence.test.js` (workdir: `web/`)
Expected: PASS (4/4 tests).

---

### Task 4: Wire History Race Guard, Snapshot Sanitization, and Checkbox Selection Reset

**Files:**

- Modify: `web/src/store/history.ts`
- Modify: `web/src/hooks/usePath.ts:1-16,100-120`
- Modify: `web/src/store/obj.ts:218-220`

**Interfaces:**

- Consumes: `sanitizeHistoryObj`, `getLruHistory`, `setLruHistory` from `~/utils/history-snapshot`; `createRequestSequence` from `~/utils/request-sequence`
- Produces (`web/src/store/history.ts`): `export const cancelRecovery: () => void` (re-exported via `~/store`)

- [ ] **Step 1: Update `web/src/store/history.ts`**

- Create `const recoverSequence = createRequestSequence()` and export `const cancelRecovery = () => { recoverSequence.cancel() }`.
- In `recordHistory(path, page?)`:
  - Check state guard first (`![State.FetchingMore, State.Folder, State.File].includes(objStore.state)`) before cloning.
  - Sanitize via `sanitizeHistoryObj(objStore, State.FetchingMore, State.Folder)`.
  - Store via `setLruHistory(HistoryMap, key, history)`.
- In `recoverHistory(path, page?)`:
  - `const token = recoverSequence.next()`
  - `const history = getLruHistory(HistoryMap, key)` — if `!history`, return.
  - Check `if (!recoverSequence.isCurrent(token)) return` **before** `setGlobalPage(history.page)` and `shouldKeepState() || ObjStore.setState(State.Initial)`.
  - After first `await waitForNextFrame()`, check `if (!recoverSequence.isCurrent(token)) return`.
  - Apply `ObjStore.set(sanitizeHistoryObj(history.obj as typeof objStore, State.FetchingMore, State.Folder))`.
  - After second `await waitForNextFrame()`, check `if (!recoverSequence.isCurrent(token)) return`.
  - Apply `window.scroll({ top: history.scroll })`.
- In `clearHistory(path, page?)`: call `cancelRecovery()` and delete from `HistoryMap` if present.

- [ ] **Step 2: Update `web/src/hooks/usePath.ts`**

- Import `cancelRecovery` from `~/store`.
- Call `cancelRecovery()` inside `handlePathChange` before `if (hasHistory(path, index))`.

- [ ] **Step 3: Update `toggleCheckbox()` in `web/src/store/obj.ts`**

- When enabling checkbox mode (`const next = !checkboxOpen(); if (next)`), call `selectAll(false)` and reset `lastChecked.start = -1; lastChecked.end = -1;`.
- Then `setCheckboxOpen(next ? "true" : "false")`.

- [ ] **Step 4: Verify TypeScript & ESLint**

Run: `pnpm lint` (workdir: `web/`)
Expected: PASS with 0 errors.

---

### Task 5: Pure Keyboard State, `key-event.ts` DOM Reset + jsdom Test

**Files:**

- Create: `web/src/utils/key-state.ts`
- Test: `web/src/utils/key-state.test.js`
- Modify: `web/src/store/key-event.ts`
- Modify: `web/src/store/obj.ts:7`
- Test: `web/src/store/key-event.test.js`

**Interfaces:**

- Consumes: none (`key-state.ts`); `../utils/key-state` (`key-event.ts`)
- Produces:
  - `web/src/utils/key-state.ts`: `keyPressed`, `pressKey(key: string): void`, `releaseKey(key: string): void`, `clearAllKeys(): void`
  - `web/src/store/key-event.ts`: re-exports `keyPressed`

- [ ] **Step 1: Write failing tests `web/src/utils/key-state.test.js` and `web/src/store/key-event.test.js`**

`web/src/utils/key-state.test.js`:

```js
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
```

`web/src/store/key-event.test.js` (using `jsdom` + `node:module` `registerHooks` to resolve extensionless `.ts` imports, setting global `window`/`document` before dynamic import):

```js
import test, { beforeEach } from "node:test"
import assert from "node:assert/strict"
import { registerHooks } from "node:module"
import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { JSDOM } from "jsdom"

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier.startsWith(".") &&
      !specifier.endsWith(".ts") &&
      !specifier.endsWith(".js")
    ) {
      const candidate = fileURLToPath(
        new URL(`${specifier}.ts`, context.parentURL),
      )
      if (existsSync(candidate)) {
        return nextResolve(`${specifier}.ts`, context)
      }
    }
    return nextResolve(specifier, context)
  },
})

const dom = new JSDOM("<!doctype html><html><body></body></html>")
globalThis.window = dom.window
globalThis.document = dom.window.document

const { keyPressed } = await import("./key-event.ts")
const { clearAllKeys } = await import("../utils/key-state.ts")

beforeEach(() => {
  clearAllKeys()
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: false,
  })
})

test("keydown sets Shift and keyup/blur/visibilitychange clear it", () => {
  document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Shift" }))
  assert.equal(keyPressed["Shift"], true)

  document.dispatchEvent(new window.KeyboardEvent("keyup", { key: "Shift" }))
  assert.equal("Shift" in keyPressed, false)

  document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Shift" }))
  assert.equal(keyPressed["Shift"], true)
  window.dispatchEvent(new window.Event("blur"))
  assert.equal("Shift" in keyPressed, false)

  document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Shift" }))
  Object.defineProperty(document, "hidden", { configurable: true, value: true })
  document.dispatchEvent(new window.Event("visibilitychange"))
  assert.equal("Shift" in keyPressed, false)
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --experimental-strip-types --test src/utils/key-state.test.js src/store/key-event.test.js` (workdir: `web/`)
Expected: FAIL (`key-state.ts` missing, `blur`/`visibilitychange` missing in `key-event.ts`).

- [ ] **Step 3: Implement `web/src/utils/key-state.ts`, update `web/src/store/key-event.ts` and `web/src/store/obj.ts`**

- `src/utils/key-state.ts`: export `keyPressed`, `pressKey`, `releaseKey`, `clearAllKeys`.
- `src/store/key-event.ts`: import `{ keyPressed, pressKey, releaseKey, clearAllKeys } from "../utils/key-state"`, re-export `keyPressed`, attach `document` `keydown`/`keyup`, `window` `blur`, and `document` `visibilitychange` (when `document.hidden || document.visibilityState === "hidden"`).
- `src/store/obj.ts`: import `keyPressed` from `~/utils/key-state`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --experimental-strip-types --test src/utils/key-state.test.js src/store/key-event.test.js` (workdir: `web/`)
Expected: PASS (3/3 tests).

---

### Task 6: Single-Flight Helper + `Right.tsx` Fixes

**Files:**

- Create: `web/src/utils/single-flight.ts`
- Test: `web/src/utils/single-flight.test.js`
- Modify: `web/src/pages/home/toolbar/Right.tsx:37-50,297`

**Interfaces:**

- Consumes: none
- Produces (`web/src/utils/single-flight.ts`):
  - `export function createSingleFlight<TArgs extends unknown[]>(fn: (...args: TArgs) => Promise<void>): ((...args: TArgs) => Promise<boolean>) & { isRunning: () => boolean }`

- [ ] **Step 1: Write failing test `web/src/utils/single-flight.test.js`**

```js
import test from "node:test"
import assert from "node:assert/strict"
import { createSingleFlight } from "./single-flight.ts"

test("createSingleFlight ignores overlapping calls until in-flight call settles", async () => {
  let calls = 0
  let release
  const run = createSingleFlight(
    () =>
      new Promise((resolve) => {
        calls++
        release = resolve
      }),
  )

  const p1 = run()
  assert.equal(run.isRunning(), true)
  const p2 = run()
  assert.equal(calls, 1)
  assert.equal(await p2, false)

  release()
  assert.equal(await p1, true)
  assert.equal(run.isRunning(), false)

  const p3 = run()
  release()
  assert.equal(await p3, true)
  assert.equal(calls, 2)
})

test("createSingleFlight resets running flag even when fn rejects", async () => {
  const run = createSingleFlight(async () => {
    throw new Error("boom")
  })
  await assert.rejects(() => run(), /boom/)
  assert.equal(run.isRunning(), false)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test src/utils/single-flight.test.js` (workdir: `web/`)
Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement `web/src/utils/single-flight.ts` and update `web/src/pages/home/toolbar/Right.tsx`**

- `single-flight.ts`: track `let running = false`; guard `if (running) return false`; `try { running = true; await fn(...args); return true } finally { running = false }`; attach `run.isRunning = () => running`.
- `Right.tsx`: wrap `fetchJobs` with `createSingleFlight` so polling ticks skip while previous tick is still in flight; replace `"font-size": "$xs"` with `"font-size": "var(--hope-fontSizes-xs)"` on the `/@manage/tasks` `<Link>`.

- [ ] **Step 4: Run test & lint to verify**

Run: `node --experimental-strip-types --test src/utils/single-flight.test.js && pnpm lint` (workdir: `web/`)
Expected: PASS.

---

### Task 7: Context Menu Submenus (`context-menu.tsx`) & Modals/Drawers (`Search.tsx`, `LocalSettings.tsx`, `ModalWrapper.tsx`, `BatchRename.tsx`, `FolderTree.tsx`)

**Files:**

- Modify: `web/src/pages/home/folder/context-menu.tsx:65-79,175-273`
- Modify: `web/src/pages/home/folder/Search.tsx:36,185-201,246-248`
- Modify: `web/src/pages/home/toolbar/LocalSettings.tsx:140`
- Modify: `web/src/pages/home/toolbar/ModalWrapper.tsx:34`
- Modify: `web/src/pages/home/toolbar/BatchRename.tsx:376-380`
- Modify: `web/src/components/FolderTree.tsx:445`

**Interfaces:**

- Consumes: `solid-contextmenu` `<Submenu hidden={...}>` and `<Item hidden={...}>`; `getSetting` from `~/store`; `@hope-ui/solid` `blockScrollOnMount`
- Produces: static `<Submenu>` mounts in `context-menu.tsx`; non-scroll-locking modals/drawers and gated search shortcut/handler

- [ ] **Step 1: Update `web/src/pages/home/folder/context-menu.tsx`**

- Replace `<Show when={openWithPreviews().length > 0}><Submenu ...>` with `<Submenu hidden={() => openWithPreviews().length === 0} label={<ItemContent name="open_with" />}>`.
- Remove `<Show when={oneChecked()}>`:
  - Add `hidden={() => !oneChecked()}` to the single-select `copy_link` `<Item>` and `download` `<Item>`.
  - Keep `<Submenu>` `play_with` as a static sibling with `hidden={({ props }) => !oneChecked() || props?.type !== ObjType.VIDEO}`.
- Remove `<Show when={!oneChecked() && haveSelected()}>`:
  - Add `hidden={() => oneChecked() || !haveSelected()}` to both multi-select `<Submenu>`s (`copy_link` and `download`).
  - Inside multi-select `download` `<Submenu>`, replace `<Show when={UserMethods.is_admin(me()) || getSettingBool("package_download")}>` with `hidden={() => !(UserMethods.is_admin(me()) || getSettingBool("package_download"))}` on `package_download` and `playlist_download` `<Item>`s.

- [ ] **Step 2: Update `Search.tsx`, `LocalSettings.tsx`, `ModalWrapper.tsx`, `BatchRename.tsx`, `FolderTree.tsx`**

- `Search.tsx`: import `getSetting` from `~/store`; in `handler` (`name === "search"`) and `searchEvent` (`Ctrl+K` / `Cmd+K`), return early if `getSetting("search_index") === "none"` (before `e.preventDefault()`); uncomment `blockScrollOnMount={false}` on `<Modal>`.
- `LocalSettings.tsx`: add `blockScrollOnMount={false}` on `<Drawer>`.
- `ModalWrapper.tsx`: change `blockScrollOnMount={props.blockScrollOnMount}` to `blockScrollOnMount={props.blockScrollOnMount ?? false}`.
- `BatchRename.tsx`: add `blockScrollOnMount={false}` on the preview `<Modal>`.
- `FolderTree.tsx`: add `blockScrollOnMount={false}` on the `FolderChooseInput` `<Modal>`.

- [ ] **Step 3: Verify TypeScript & ESLint**

Run: `pnpm lint` (workdir: `web/`)
Expected: PASS with 0 errors.

---

### Task 8: Reactivity & Component Bugfixes (`Images.tsx`, `Header.tsx`, `Nav.tsx`, `Download.tsx`, `DetailSidebar.tsx`, `obj.ts`, `video_box.tsx`, `audio.tsx`, `useTitle.ts`)

**Files:**

- Modify: `web/src/pages/home/folder/Images.tsx:19-23`
- Modify: `web/src/pages/home/header/Header.tsx:92`
- Modify: `web/src/pages/home/Nav.tsx:58`
- Modify: `web/src/pages/home/toolbar/Download.tsx:67-105`
- Modify: `web/src/pages/home/file/DetailSidebar.tsx:11-17,104-112`
- Modify: `web/src/store/obj.ts:3-4,35-40,185-231,279-285`
- Modify: `web/src/pages/home/previews/video_box.tsx:12,145-180`
- Modify: `web/src/pages/home/previews/audio.tsx:5,64,120-123`
- Modify: `web/src/hooks/useTitle.ts:33`

**Interfaces:**

- Consumes: SolidJS `createRoot`, `createEffect`, `onCleanup`, `getOwner`, `runWithOwner`
- Produces: reactive `stickyProps()`, pure `videos()` and `layout()`, root-owned `obj.ts` computations, cancellable QR generation in `DetailSidebar`, admin-capable + resettable `PackageDownloadModal`, working `useTitle` cleanup

- [ ] **Step 1: Fix `Images.tsx`, `Header.tsx`, `Nav.tsx`, `Download.tsx`, `useTitle.ts`**

- `Images.tsx`: iterate `each={objStore.objs}` directly and wrap `<GridItem obj={obj} index={i()} />` with `<Show when={obj.is_dir}>`.
- `Header.tsx:92`: `{...stickyProps}` -> `{...stickyProps()}`.
- `Nav.tsx:58`: `{...stickyProps}` -> `{...stickyProps()}`.
- `Download.tsx`:
  - In `handler`: `if (!UserMethods.is_admin(me()) && !getSettingBool("package_download")) return`.
  - Wrap `onClose`: `const handleClose = () => { setShow("pre_tips"); onClose() }`, and pass `handleClose` to `<Modal onClose={handleClose}>`, `<PackageDownload onClose={handleClose} />`, and the Cancel `<Button onClick={handleClose}>`.
- `useTitle.ts:33`: `for (const key in valids)` -> `for (const key of valids)`.

- [ ] **Step 2: Fix `DetailSidebar.tsx`, `obj.ts`, `video_box.tsx`, `audio.tsx`**

- `DetailSidebar.tsx`: generate `QRCode.toDataURL(link, ...)` inside `createEffect` tracking `currentObjLink()`, with `let cancelled = false` and `onCleanup(() => { cancelled = true })` so stale async results do not overwrite newer links on `replace()`.
- `obj.ts`:
  - `export const layout = () => _layout()` (no signal write inside reader).
  - Wrap module-level `objStore`, `selectedNum`, `pathname`, `_layout`, `createEffect(() => { _setLayout(layoutRecord[pathname()] || local["global_default_layout"]) })`, `_checkboxOpen`, `_password`, `uploadConfig`, and `shouldKeepState` inside `createRoot(() => { ... })` and destructure them.
- `video_box.tsx`:
  - Keep `videos = createMemo(...)` completely pure (filtering `objStore.objs` and including `objStore.obj` for single-file share without mutating signals or calling `handleFolder`).
  - Move `setVideoName(...)` and `handleFolder(...)` into a `createEffect` with a `lastLoadMoreKey` + `objStore.objs.length >= objStore.total` guard to avoid duplicate/infinite fetches.
- `audio.tsx`:
  - Capture `const owner = getOwner()` at `Preview` component setup.
  - Inside `ap.on("play", ...)`, call `owner ? runWithOwner(owner, () => useTitle(current.name)) : useTitle(current.name)`.

- [ ] **Step 3: Verify TypeScript & ESLint**

Run: `pnpm lint` (workdir: `web/`)
Expected: PASS with 0 errors.

---

### Task 9: Update `package.json` Test Script, Run Full Verification (`test`, `lint`, `build`, Chrome Smoke), and Write Workspace Docs

**Files:**

- Modify: `web/package.json:36`
- Modify: `CATATAN.md`
- Modify: `web/CHANGELOG.md`

- [ ] **Step 1: Add all new test files to `web/package.json` `scripts.test`**

Append:

- `src/utils/drag-selection-state.test.js`
- `src/utils/history-snapshot.test.js`
- `src/utils/request-sequence.test.js`
- `src/utils/key-state.test.js`
- `src/utils/single-flight.test.js`
- `src/store/key-event.test.js`

- [ ] **Step 2: Run `pnpm test`, `pnpm lint`, and `pnpm build`**

Run in `web/`:

- `pnpm test` → Expected: all existing (40) + all new tests pass, 0 failures.
- `pnpm lint` → Expected: 0 errors (`tsc` + `eslint`).
- `pnpm build` → Expected: Vite production build succeeds.

- [ ] **Step 3: Chrome runtime smoke verification (dev server + `http://127.0.0.1:5244` if running)**

Verify the scenarios listed in the spec (`drag-select` + item click, release mouse outside viewport + scroll/arrows, toggle 1 <-> multi <-> 0 selection with context menu, rapid Back + folder click, repeated open/close of `LocalSettings`/`Search`, `Shift` + `Alt+Tab` + checkbox click, right-click then checkbox toggle, `Ctrl+K` with `search_index = none`, Next/Prev preview in `DetailSidebar`) and inspect browser console for 0 runtime errors / `createRoot` warnings.

- [ ] **Step 4: Update `CATATAN.md` and `web/CHANGELOG.md` (`[Unreleased]`)**

- `CATATAN.md`: append a dated entry (`2026-11-27`) under `## Riwayat Kerja` in Bahasa Indonesia with gejala/masalah, akar masalah, fix yang diterapkan, hasil verifikasi (`pnpm test`, `pnpm lint`, `pnpm build`, Chrome smoke), and list of touched files.
- `web/CHANGELOG.md`: add user-facing entries under `## [Unreleased]` → `### Fixed` (and `### Changed` if applicable) in Bahasa Indonesia.

- [ ] **Step 5: Re-sync CodeGraph index (recommended after multi-file edits)**

Run: `codegraph sync web` (or `codegraph sync .` from `web/`) if available.

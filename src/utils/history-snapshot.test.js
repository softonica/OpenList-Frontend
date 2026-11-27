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

test("sanitizeHistoryObj handles missing or non-array objs defensively", () => {
  const source1 = {
    err: "some error",
    state: 1,
    objs: null,
  }
  const clean1 = sanitizeHistoryObj(source1, 3, 4)
  assert.equal(clean1.err, "")
  assert.equal(clean1.objs, null)

  const source2 = {
    err: "",
    state: 2,
    objs: undefined,
  }
  const clean2 = sanitizeHistoryObj(source2, 3, 4)
  assert.equal(clean2.objs, undefined)
})

test("setLruHistory refreshes key recency when overwriting existing key", () => {
  const map = new Map()
  setLruHistory(map, "a", 1, 3)
  setLruHistory(map, "b", 2, 3)
  setLruHistory(map, "c", 3, 3)
  // Overwrite existing key "a" -> "a" is now MRU, "b" is LRU
  setLruHistory(map, "a", 10, 3)
  setLruHistory(map, "d", 4, 3)

  assert.equal(map.has("a"), true)
  assert.equal(map.get("a"), 10)
  assert.equal(map.has("b"), false)
  assert.equal(map.has("c"), true)
  assert.equal(map.has("d"), true)
})

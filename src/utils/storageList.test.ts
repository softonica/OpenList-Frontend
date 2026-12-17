import test from "node:test"
import assert from "node:assert/strict"
// @ts-expect-error TS5097
import { storageListRequestConfig } from "./storageList.ts"

test("storage list initial load does not force refresh", () => {
  assert.equal(storageListRequestConfig(), undefined)
  assert.equal(storageListRequestConfig(false), undefined)
})

test("storage list force refresh sends refresh=true", () => {
  assert.deepEqual(storageListRequestConfig(true), {
    params: { refresh: true },
  })
})

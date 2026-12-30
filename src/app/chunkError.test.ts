import test from "node:test"
import assert from "node:assert/strict"
import {
  CHUNK_RELOAD_WINDOW_MS,
  isChunkLoadError,
  shouldReloadChunkError,
  // @ts-expect-error TS5097
} from "./chunkError.ts"

test("chunk reload is allowed once per window", () => {
  assert.equal(CHUNK_RELOAD_WINDOW_MS, 10000)
  assert.equal(shouldReloadChunkError(1000, 0), true)
  assert.equal(shouldReloadChunkError(1000, 1000), false)
  assert.equal(shouldReloadChunkError(10999, 1000), false)
  assert.equal(shouldReloadChunkError(11000, 1000), true)
  assert.equal(shouldReloadChunkError(11001, 1000), true)
})

test("detects dynamic import and chunk load failures", () => {
  assert.equal(
    isChunkLoadError(
      new TypeError(
        "Failed to fetch dynamically imported module: https://sg.gofile.my.id/assets/video-B3E4Es1s.js",
      ),
    ),
    true,
  )
  assert.equal(
    isChunkLoadError(new Error("error loading dynamically imported module")),
    true,
  )
  assert.equal(
    isChunkLoadError(new Error("Importing a module script failed.")),
    true,
  )
  assert.equal(
    isChunkLoadError(new Error("Unable to preload CSS for /assets/x.css")),
    true,
  )
  assert.equal(isChunkLoadError(new Error("Loading chunk 42 failed")), true)
  const chunkError = new Error("request failed")
  chunkError.name = "ChunkLoadError"
  assert.equal(isChunkLoadError(chunkError), true)
})

test("does not classify unrelated errors as chunk load failures", () => {
  assert.equal(isChunkLoadError(new Error("boom")), false)
  assert.equal(isChunkLoadError(null), false)
  assert.equal(isChunkLoadError(undefined), false)
  assert.equal(isChunkLoadError({}), false)
  assert.equal(
    isChunkLoadError("Failed to fetch dynamically imported module"),
    false,
  )
})

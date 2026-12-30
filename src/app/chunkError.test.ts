import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  CHUNK_RELOAD_WINDOW_MS,
  isChunkLoadError,
  isOptionalChunkImportActive,
  shouldReloadChunkError,
  withOptionalChunkImport,
  // @ts-expect-error TS5097
} from "./chunkError.ts"

const source = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8")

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

test("optional chunk imports suppress auto reload while in flight", async () => {
  let resolve!: (value: string) => void
  const pending = new Promise<string>((r) => {
    resolve = r
  })
  assert.equal(isOptionalChunkImportActive(), false)
  const wrapped = withOptionalChunkImport(() => pending)
  assert.equal(isOptionalChunkImportActive(), true)
  assert.equal(shouldReloadChunkError(1000, 0), false)
  resolve("ok")
  assert.equal(await wrapped, "ok")
  assert.equal(isOptionalChunkImportActive(), false)
  assert.equal(shouldReloadChunkError(1000, 0), true)

  await assert.rejects(
    withOptionalChunkImport(() => Promise.reject(new Error("optional failed"))),
    /optional failed/,
  )
  assert.equal(isOptionalChunkImportActive(), false)
})

test("preview error boundary uses the shared friendly chunk error fallback", () => {
  const file = source("../pages/home/file/File.tsx")
  const app = source("./index.tsx")
  assert.match(file, /isChunkLoadError\(err\)/)
  assert.match(file, /ChunkErrorFallback/)
  assert.match(app, /ChunkErrorFallback/)
  assert.match(source("./ChunkErrorFallback.tsx"), /home\.chunk_load_failed/)
  assert.match(source("./ChunkErrorFallback.tsx"), /home\.chunk_load_retry/)
})

test("video preview keeps optional mediabunny imports lazy and attaches audio before handlers", () => {
  const video = source("../pages/home/previews/video.tsx")
  assert.doesNotMatch(
    video,
    /^import .* from "(?:~\/components\/artplayer-proxy-mediabunny|@mediabunny\/ac3)/m,
  )
  for (const mod of [
    "@mediabunny/ac3",
    "~/components/artplayer-proxy-mediabunny",
    "~/components/artplayer-proxy-mediabunny/AudioPatch",
    "~/components/artplayer-proxy-mediabunny/Prefetcher",
  ]) {
    const escaped = mod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    assert.match(
      video,
      new RegExp(
        `withOptionalChunkImport\\(\\s*\\(\\)\\s*=>\\s*import\\(\\s*"${escaped}"`,
      ),
      `optional import not wrapped: ${mod}`,
    )
  }
  const createAt = video.indexOf("player = new Artplayer(option)")
  const readyAt = video.indexOf('player.on("ready"')
  assert.ok(createAt > 0 && readyAt > createAt)
  assert.doesNotMatch(
    video.slice(createAt, readyAt),
    /\bawait\b/,
    "no await between player creation and event handler registration",
  )
})

import test from "node:test"
import assert from "node:assert/strict"
import {
  mergeWatcherProfile,
  normalizeWatcherExtensions,
  watcherPollDelay,
  // @ts-expect-error TS5097
} from "./encodeWatcher.ts"

test("mergeWatcherProfile preserves advanced fields omitted by the form", () => {
  const base = {
    video_codec: "hevc",
    crf: 27,
    container: "mp4",
    resolution: "720p",
    audio_langs: ["eng"],
    subtitle_langs: ["eng"],
    threads: 2,
    tune: "film",
    overwrite: true,
  }
  const merged = mergeWatcherProfile(base, {
    video_codec: "h264",
    crf: 31,
  })
  assert.equal(merged.video_codec, "h264")
  assert.equal(merged.crf, 31)
  assert.equal(merged.container, "mp4")
  assert.equal(merged.resolution, "720p")
  assert.deepEqual(merged.audio_langs, ["eng"])
  assert.deepEqual(merged.subtitle_langs, ["eng"])
  assert.equal(merged.threads, 2)
  assert.equal(merged.tune, "film")
  assert.equal(merged.overwrite, true)
  assert.equal(base.video_codec, "hevc")
})

test("normalizeWatcherExtensions ignores case, order, and dots", () => {
  assert.equal(normalizeWatcherExtensions("MP4, .mkv,mp4"), "mkv,mp4")
  assert.equal(normalizeWatcherExtensions(["mkv", "MP4"]), "mkv,mp4")
})

test("watcherPollDelay slows down when auto-encode is off", () => {
  assert.equal(watcherPollDelay(true, false, false), 3000)
  assert.equal(watcherPollDelay(false, true, true), 3000)
  assert.equal(watcherPollDelay(false, true, false), 15000)
  assert.equal(watcherPollDelay(false, false, true), 15000)
})

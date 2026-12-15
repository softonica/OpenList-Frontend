import test from "node:test"
import assert from "node:assert/strict"
// Node's type stripping needs the explicit .ts extension, which TypeScript
// only permits through allowImportingTsExtensions; the test runs via node.
import {
  MEDIA_AUDIO_EXTS,
  MEDIA_SUBTITLE_EXTS,
  MEDIA_VIDEO_EXTS,
  buildTimelineBars,
  formatBytes,
  formatClock,
  formatPercent,
  isActiveMediaStatus,
  mediaOutputName,
  outputPath,
  phaseLabelKey,
  progressIsIndeterminate,
  retryEligible,
  statusColor,
  statusLabelKey,
  // @ts-expect-error TS5097
} from "./mediaFormat.ts"

test("formatClock", () => {
  assert.equal(formatClock(undefined), "—")
  assert.equal(formatClock(Number.NaN), "—")
  assert.equal(formatClock(-1), "—")
  assert.equal(formatClock(0), "0:00")
  assert.equal(formatClock(5), "0:05")
  assert.equal(formatClock(65), "1:05")
  assert.equal(formatClock(600), "10:00")
  assert.equal(formatClock(3599), "59:59")
  assert.equal(formatClock(3600), "01:00:00")
  assert.equal(formatClock(3661), "01:01:01")
  assert.equal(formatClock(36000), "10:00:00")
  assert.equal(formatClock(65.9), "1:05")
})

test("formatBytes", () => {
  assert.equal(formatBytes(undefined), "—")
  assert.equal(formatBytes(Number.NaN), "—")
  assert.equal(formatBytes(-1), "—")
  assert.equal(formatBytes(0), "0 B")
  assert.equal(formatBytes(512), "512 B")
  assert.equal(formatBytes(1023), "1023 B")
  assert.equal(formatBytes(1024), "1 KB")
  assert.equal(formatBytes(1536), "1.5 KB")
  assert.equal(formatBytes(1024 * 1024), "1 MB")
  assert.equal(formatBytes(Math.round(1.25 * 1024 * 1024)), "1.25 MB")
  assert.equal(formatBytes(1024 * 1024 * 1024), "1 GB")
  assert.equal(formatBytes(2.5 * 1024 * 1024 * 1024), "2.5 GB")
})

test("formatPercent", () => {
  assert.equal(formatPercent(undefined), "—")
  assert.equal(formatPercent(Number.NaN), "—")
  assert.equal(formatPercent(0), "0%")
  assert.equal(formatPercent(0.42), "42%")
  assert.equal(formatPercent(1), "100%")
  assert.equal(formatPercent(1.5), "100%")
  assert.equal(formatPercent(-0.5), "0%")
  assert.equal(formatPercent(0.999), "100%")
})

test("status helpers", () => {
  assert.equal(isActiveMediaStatus("pending"), true)
  assert.equal(isActiveMediaStatus("downloading"), true)
  assert.equal(isActiveMediaStatus("processing"), true)
  assert.equal(isActiveMediaStatus("uploading"), true)
  assert.equal(isActiveMediaStatus("done"), false)
  assert.equal(isActiveMediaStatus("failed"), false)
  assert.equal(isActiveMediaStatus("cancelled"), false)

  assert.equal(statusColor("pending"), "neutral")
  assert.equal(statusColor("downloading"), "info")
  assert.equal(statusColor("processing"), "accent")
  assert.equal(statusColor("uploading"), "info")
  assert.equal(statusColor("done"), "success")
  assert.equal(statusColor("failed"), "danger")
  assert.equal(statusColor("cancelled"), "danger")

  assert.equal(statusLabelKey("pending"), "manage.media_tasks.status_pending")
  assert.equal(
    statusLabelKey("processing"),
    "manage.media_tasks.status_processing",
  )
  assert.equal(statusLabelKey("done"), "manage.media_tasks.status_done")
  assert.equal(phaseLabelKey("queued"), "manage.media_tasks.phase_queued")
  assert.equal(phaseLabelKey("muxing"), "manage.media_tasks.phase_muxing")
  assert.equal(
    phaseLabelKey("publishing"),
    "manage.media_tasks.phase_publishing",
  )
})

test("progressIsIndeterminate", () => {
  assert.equal(
    progressIsIndeterminate({
      status: "pending",
      phase: "queued",
      progress: 0,
    }),
    true,
  )
  assert.equal(
    progressIsIndeterminate({
      status: "processing",
      phase: "probing",
      progress: 0,
    }),
    true,
  )
  assert.equal(
    progressIsIndeterminate({
      status: "processing",
      phase: "muxing",
      progress: 0,
    }),
    true,
  )
  assert.equal(
    progressIsIndeterminate({
      status: "processing",
      phase: "demuxing",
      progress: 0,
    }),
    true,
  )
  assert.equal(
    progressIsIndeterminate({
      status: "processing",
      phase: "verifying",
      progress: 0,
    }),
    true,
  )
  assert.equal(
    progressIsIndeterminate({
      status: "processing",
      phase: "muxing",
      progress: 0.4,
    }),
    false,
  )
  assert.equal(
    progressIsIndeterminate({
      status: "downloading",
      phase: "downloading",
      progress: 0,
    }),
    false,
  )
  assert.equal(
    progressIsIndeterminate({
      status: "uploading",
      phase: "uploading",
      progress: 0,
    }),
    false,
  )
  assert.equal(
    progressIsIndeterminate({ status: "done", phase: "muxing", progress: 0 }),
    false,
  )
  assert.equal(
    progressIsIndeterminate({
      status: "failed",
      phase: "muxing",
      progress: 0,
    }),
    false,
  )
  assert.equal(
    progressIsIndeterminate({
      status: "cancelled",
      phase: "queued",
      progress: 0,
    }),
    false,
  )
})

test("retryEligible", () => {
  assert.equal(retryEligible("failed"), true)
  assert.equal(retryEligible("cancelled"), true)
  assert.equal(retryEligible("done"), false)
  assert.equal(retryEligible("pending"), false)
  assert.equal(retryEligible("processing"), false)
})

test("outputPath and mediaOutputName", () => {
  assert.equal(
    outputPath({
      output_path: "/Output/result.mkv",
      dst_dir: "/Output",
      dst_name: "result.mkv",
    }),
    "/Output/result.mkv",
  )
  assert.equal(
    mediaOutputName({
      output_path: "/Output/result.mkv",
      dst_dir: "/Output",
      dst_name: "ignored.mkv",
    }),
    "result.mkv",
  )
  assert.equal(
    outputPath({ output_path: "", dst_dir: "/Output", dst_name: "a.mkv" }),
    "/Output/a.mkv",
  )
  assert.equal(
    outputPath({ output_path: "", dst_dir: "/Output/", dst_name: "a.mkv" }),
    "/Output/a.mkv",
  )
  assert.equal(
    mediaOutputName({ output_path: "", dst_dir: "/Output", dst_name: "a.mkv" }),
    "a.mkv",
  )
  assert.equal(outputPath({ output_path: "", dst_dir: "", dst_name: "" }), "")
  assert.equal(
    mediaOutputName({ output_path: "", dst_dir: "", dst_name: "" }),
    "—",
  )
})

test("buildTimelineBars without trim spans the full duration", () => {
  const bars = buildTimelineBars([
    { id: "v", kind: "video", durationSec: 100 },
    { id: "a", kind: "audio", durationSec: 50 },
  ])
  assert.equal(bars.length, 2)
  assert.equal(bars[0].startPct, 0)
  assert.equal(bars[0].widthPct, 1)
  assert.equal(bars[0].delayPct, 0)
  assert.equal(bars[0].color, "$accent9")
  assert.equal(bars[1].startPct, 0)
  assert.equal(bars[1].widthPct, 0.5)
  assert.equal(bars[1].color, "$info9")
})

test("buildTimelineBars applies trim", () => {
  const bars = buildTimelineBars([
    {
      id: "v",
      kind: "video",
      durationSec: 100,
      trimStartSec: 20,
      trimEndSec: 80,
    },
  ])
  assert.equal(bars[0].startPct, 0.2)
  assert.equal(bars[0].widthPct, 0.6)
  assert.equal(bars[0].delayPct, 0)
})

test("buildTimelineBars applies positive and negative delay", () => {
  const bars = buildTimelineBars([
    { id: "s1", kind: "subtitle", durationSec: 100, delayMs: 10000 },
    { id: "s2", kind: "subtitle", durationSec: 100, delayMs: -5000 },
    {
      id: "s3",
      kind: "subtitle",
      durationSec: 100,
      trimStartSec: 10,
      delayMs: -20000,
    },
  ])
  assert.equal(bars[0].startPct, 0.1)
  assert.equal(bars[0].delayPct, 0.1)
  assert.equal(bars[0].widthPct, 0.9)
  assert.equal(bars[0].color, "$warning9")
  assert.equal(bars[1].startPct, 0)
  assert.equal(bars[1].delayPct, 0)
  assert.equal(bars[1].widthPct, 0.95)
  assert.equal(bars[2].startPct, 0)
  assert.equal(bars[2].widthPct, 0.8)
})

test("buildTimelineBars honors explicit total and zero duration", () => {
  const bars = buildTimelineBars(
    [
      { id: "v", kind: "video", durationSec: 50 },
      { id: "zero", kind: "audio", durationSec: 0 },
    ],
    200,
  )
  assert.equal(bars[0].startPct, 0)
  assert.equal(bars[0].widthPct, 0.25)
  assert.equal(bars[1].startPct, 0)
  assert.equal(bars[1].widthPct, 0)

  const empty = buildTimelineBars([
    { id: "zero", kind: "audio", durationSec: 0 },
  ])
  assert.equal(empty[0].startPct, 0)
  assert.equal(empty[0].widthPct, 0)
  assert.deepEqual(buildTimelineBars([]), [])
})

test("extension sets contain the spec values", () => {
  for (const ext of ["mkv", "mp4", "webm", "mov", "avi", "ts", "m2ts", "flv"]) {
    assert.equal(MEDIA_VIDEO_EXTS.has(ext), true, ext)
  }
  for (const ext of [
    "opus",
    "mp3",
    "aac",
    "flac",
    "m4a",
    "ogg",
    "wav",
    "mka",
  ]) {
    assert.equal(MEDIA_AUDIO_EXTS.has(ext), true, ext)
  }
  for (const ext of ["srt", "vtt", "ass", "ssa"]) {
    assert.equal(MEDIA_SUBTITLE_EXTS.has(ext), true, ext)
  }
  assert.equal(MEDIA_VIDEO_EXTS.has("srt"), false)
  assert.equal(MEDIA_AUDIO_EXTS.has("mkv"), false)
  assert.equal(MEDIA_SUBTITLE_EXTS.has("mp3"), false)
})

import type { MediaJobSummary, MediaPhase, MediaStatus } from "~/types/media"

// Extension sets (without dot, lowercase) matching spec section 7.5.1. Used
// by MediaFilePicker role filtering; demux has no strict extension filter.
export const MEDIA_VIDEO_EXTS: ReadonlySet<string> = new Set([
  "mkv",
  "mp4",
  "webm",
  "mov",
  "avi",
  "ts",
  "m2ts",
  "mts",
  "flv",
  "wmv",
  "m4v",
  "mpg",
  "mpeg",
  "ogv",
  "3gp",
  "rmvb",
  "rm",
  "vob",
  "asf",
])

export const MEDIA_AUDIO_EXTS: ReadonlySet<string> = new Set([
  "opus",
  "mp3",
  "aac",
  "flac",
  "m4a",
  "ogg",
  "oga",
  "wav",
  "mka",
])

export const MEDIA_SUBTITLE_EXTS: ReadonlySet<string> = new Set([
  "srt",
  "vtt",
  "ass",
  "ssa",
])

const ACTIVE_STATUSES: ReadonlySet<MediaStatus> = new Set([
  "pending",
  "downloading",
  "processing",
  "uploading",
])

const INDETERMINATE_PHASES: ReadonlySet<MediaPhase> = new Set([
  "queued",
  "probing",
  "muxing",
  "demuxing",
  "verifying",
])

export type MediaStatusColor =
  "neutral" | "info" | "accent" | "warning" | "success" | "danger"

const STATUS_COLORS: Record<MediaStatus, MediaStatusColor> = {
  pending: "neutral",
  downloading: "info",
  processing: "accent",
  uploading: "info",
  done: "success",
  failed: "danger",
  cancelled: "danger",
}

export type MediaTimelineTrackKind = "video" | "audio" | "subtitle"

export interface MediaTimelineTrackInput {
  id: string
  kind: MediaTimelineTrackKind
  label?: string
  durationSec: number
  trimStartSec?: number | null
  trimEndSec?: number | null
  delayMs?: number
}

export interface MediaTimelineBar {
  id: string
  kind: MediaTimelineTrackKind
  label?: string
  startPct: number
  widthPct: number
  delayPct: number
  color: string
}

const TRACK_COLORS: Record<MediaTimelineTrackKind, string> = {
  video: "$accent9",
  audio: "$info9",
  subtitle: "$warning9",
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function finiteOr(value: number | undefined | null, fallback: number): number {
  return value !== undefined && value !== null && Number.isFinite(value)
    ? value
    : fallback
}

export function formatClock(seconds?: number): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return "—"
  }
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const pad = (part: number) => String(part).padStart(2, "0")
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(secs)}`
  }
  return `${minutes}:${pad(secs)}`
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return "—"
  }
  const units = ["B", "KB", "MB", "GB"] as const
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  if (unit === 0) {
    return `${Math.trunc(value)} B`
  }
  let rounded = Number(value.toFixed(2))
  // Rounding can push e.g. 1023.999 KB up to 1024 KB; promote a unit instead.
  while (rounded >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
    rounded = Number(value.toFixed(2))
  }
  return `${rounded} ${units[unit]}`
}

export function formatPercent(fraction?: number): string {
  if (fraction === undefined || !Number.isFinite(fraction)) {
    return "—"
  }
  return `${Math.round(clamp(fraction, 0, 1) * 100)}%`
}

export function isActiveMediaStatus(status: MediaStatus): boolean {
  return ACTIVE_STATUSES.has(status)
}

export function statusColor(status: MediaStatus): MediaStatusColor {
  return STATUS_COLORS[status] ?? "neutral"
}

export function statusLabelKey(status: MediaStatus): string {
  return `manage.media_tasks.status_${status}`
}

export function phaseLabelKey(phase: MediaPhase): string {
  return `manage.media_tasks.phase_${phase}`
}

export function progressIsIndeterminate(
  job: Pick<MediaJobSummary, "status" | "phase" | "progress">,
): boolean {
  if (!isActiveMediaStatus(job.status)) {
    return false
  }
  if (!INDETERMINATE_PHASES.has(job.phase)) {
    return false
  }
  return !Number.isFinite(job.progress) || job.progress <= 0
}

export function retryEligible(status: MediaStatus): boolean {
  return status === "failed" || status === "cancelled"
}

export function outputPath(
  job: Pick<MediaJobSummary, "output_path" | "dst_dir" | "dst_name">,
): string {
  if (job.output_path) {
    return job.output_path
  }
  if (job.dst_dir && job.dst_name) {
    const dir =
      job.dst_dir.length > 1 ? job.dst_dir.replace(/\/+$/, "") : job.dst_dir
    return dir.endsWith("/")
      ? `${dir}${job.dst_name}`
      : `${dir}/${job.dst_name}`
  }
  return job.dst_name || job.dst_dir || ""
}

export function mediaOutputName(
  job: Pick<MediaJobSummary, "output_path" | "dst_dir" | "dst_name">,
): string {
  const full = outputPath(job)
  if (!full) {
    return "—"
  }
  const parts = full.split("/").filter(Boolean)
  return parts[parts.length - 1] || full
}

export function buildTimelineBars(
  tracks: MediaTimelineTrackInput[],
  totalDurationSec?: number,
): MediaTimelineBar[] {
  const durations = tracks.map((track) =>
    Math.max(0, finiteOr(track.durationSec, 0)),
  )
  const fallbackTotal = durations.reduce(
    (max, duration) => Math.max(max, duration),
    0,
  )
  const total =
    totalDurationSec !== undefined &&
    Number.isFinite(totalDurationSec) &&
    totalDurationSec > 0
      ? totalDurationSec
      : fallbackTotal

  return tracks.map((track, index) => {
    const duration = durations[index]
    const trimStart = clamp(finiteOr(track.trimStartSec, 0), 0, duration)
    const trimEnd = clamp(
      finiteOr(track.trimEndSec, duration),
      trimStart,
      duration,
    )
    const delaySec = finiteOr(track.delayMs, 0) / 1000
    if (total <= 0) {
      return {
        id: track.id,
        kind: track.kind,
        label: track.label,
        startPct: 0,
        widthPct: 0,
        delayPct: 0,
        color: TRACK_COLORS[track.kind] ?? "$accent9",
      }
    }
    const start = clamp(trimStart + delaySec, 0, total)
    const end = clamp(trimEnd + delaySec, start, total)
    return {
      id: track.id,
      kind: track.kind,
      label: track.label,
      startPct: clamp(start / total, 0, 1),
      widthPct: duration <= 0 ? 0 : clamp((end - start) / total, 0, 1),
      delayPct: clamp(delaySec / total, 0, 1),
      color: TRACK_COLORS[track.kind] ?? "$accent9",
    }
  })
}

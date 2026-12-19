import type { EncodeJob, EncodeStatus } from "~/types/encode"

const STATUS_RANK: Record<EncodeStatus, number> = {
  encoding: 0,
  uploading: 1,
  downloading: 2,
  paused: 3,
  pending: 4,
  done: 5,
  failed: 5,
  cancelled: 5,
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "—"
  }
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }
  if (minutes > 0) {
    return `${minutes}m ${secs}s`
  }
  return `${secs}s`
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "—"
  }
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  return [hours, minutes, secs]
    .map((part) => String(part).padStart(2, "0"))
    .join(":")
}

export function statusRank(status: EncodeStatus): number {
  return STATUS_RANK[status] ?? 5
}

// Failed and cancelled encode jobs can be retried from the Finished list.
export function encodeRetryEligible(status: EncodeStatus): boolean {
  return status === "failed" || status === "cancelled"
}

// The Encode Jobs page must keep polling even when its last response had no
// active jobs. A batch submitted from another page creates pending jobs that
// would otherwise stay invisible until a manual refresh.
export function encodePollDelay(activeCount: number): number {
  return activeCount > 0 ? 3000 : 15000
}

export function orderJobIds(
  prevOrder: string[],
  incoming: EncodeJob[],
  sort: "active" | "newest",
): string[] {
  const byId = new Map(incoming.map((encodeJob) => [encodeJob.id, encodeJob]))

  if (sort === "newest") {
    return incoming
      .slice()
      .sort((a, b) => createdAtMs(b) - createdAtMs(a))
      .map((encodeJob) => encodeJob.id)
  }

  const ordered: string[] = []
  const seen = new Set<string>()
  for (const id of prevOrder) {
    if (!seen.has(id) && byId.has(id)) {
      seen.add(id)
      ordered.push(id)
    }
  }

  const additions = incoming
    .filter((encodeJob) => !seen.has(encodeJob.id))
    .sort((a, b) => {
      const rankDiff = statusRank(a.status) - statusRank(b.status)
      if (rankDiff !== 0) {
        return rankDiff
      }
      return createdAtMs(a) - createdAtMs(b)
    })

  for (const encodeJob of additions) {
    const rank = statusRank(encodeJob.status)
    const index = ordered.findIndex((id) => {
      const other = byId.get(id)
      return other !== undefined && statusRank(other.status) > rank
    })
    if (index === -1) {
      ordered.push(encodeJob.id)
    } else {
      ordered.splice(index, 0, encodeJob.id)
    }
  }

  return ordered.slice().sort((a, b) => {
    const aJob = byId.get(a)
    const bJob = byId.get(b)
    if (aJob === undefined || bJob === undefined) {
      return 0
    }
    return statusRank(aJob.status) - statusRank(bJob.status)
  })
}

// Encode Jobs keeps currently processed jobs at the top; pending jobs follow
// in queue order.
export function orderActiveEncodeJobIds(
  prevOrder: string[],
  incoming: EncodeJob[],
): string[] {
  return orderJobIds(prevOrder, incoming, "active")
}

export function estimatedFinalBytes(encodeJob: EncodeJob): number | undefined {
  const outputBytes = encodeJob.output_bytes
  if (
    outputBytes === undefined ||
    !Number.isFinite(outputBytes) ||
    outputBytes <= 0
  ) {
    return undefined
  }
  if (!Number.isFinite(encodeJob.progress) || encodeJob.progress < 0.02) {
    return undefined
  }
  return outputBytes / encodeJob.progress
}

export function totalFrames(encodeJob: EncodeJob): number | undefined {
  const duration = encodeJob.media_duration_sec
  const fps = encodeJob.source_fps
  if (duration === undefined || fps === undefined) {
    return undefined
  }
  if (
    !Number.isFinite(duration) ||
    !Number.isFinite(fps) ||
    duration <= 0 ||
    fps <= 0
  ) {
    return undefined
  }
  return Math.round(duration * fps)
}

export function transferBytesText(
  encodeJob: EncodeJob,
  formatBytes: (bytes: number) => string,
): string {
  const total = encodeJob.transfer_total
  if (!Number.isFinite(total) || (total as number) <= 0) {
    return "—"
  }
  const rawDone = encodeJob.transfer_done
  const done =
    Number.isFinite(rawDone) && (rawDone as number) >= 0
      ? (rawDone as number)
      : 0
  return `${formatBytes(done)} / ${formatBytes(total as number)}`
}

function createdAtMs(encodeJob: EncodeJob): number {
  const value = Date.parse(encodeJob.created_at)
  return Number.isNaN(value) ? 0 : value
}

import type { EncodeWatcherProfile } from "~/types/encodeWatcher"

// Merge the edits from the form over the latest server profile so advanced
// fields that have no form control (container, resolution, languages, tune,
// threads, overwrite, ...) round-trip unchanged.
export function mergeWatcherProfile(
  base: EncodeWatcherProfile | undefined,
  updates: EncodeWatcherProfile,
): EncodeWatcherProfile {
  return { ...(base ?? {}), ...updates }
}

export const WATCHER_ACTIVE_POLL_MS = 3000
export const WATCHER_IDLE_POLL_MS = 15000

export function normalizeWatcherExtensions(
  value: string | readonly string[],
): string {
  const parts = Array.isArray(value) ? value : String(value).split(",")
  return Array.from(
    new Set(
      parts
        .map((part) => part.trim().toLowerCase().replace(/^\./, ""))
        .filter(Boolean),
    ),
  )
    .sort()
    .join(",")
}

// Adaptive poll delay: pending batch submissions and active auto-encode work
// poll fast; when auto-encode is off a waiting/non-terminal item can sit
// unchanged for a long time, so slow down to the idle cadence.
export function watcherPollDelay(
  hasPendingQueue: boolean,
  hasNonTerminalItem: boolean,
  autoEnabled: boolean,
): number {
  if (hasPendingQueue) return WATCHER_ACTIVE_POLL_MS
  if (hasNonTerminalItem && autoEnabled) return WATCHER_ACTIVE_POLL_MS
  return WATCHER_IDLE_POLL_MS
}

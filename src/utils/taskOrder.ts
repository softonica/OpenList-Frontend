// Shared ordering for task lists: jobs that are actively being processed
// always come before waiting/pending ones, and finished items stay below.

// Mirrors TaskStateEnum in pages/manage/tasks/Task.tsx.
const TASK_ACTIVE_RANK: Record<number, number> = {
  1: 0, // running
  3: 1, // canceling
  6: 2, // failing
  0: 3, // pending
  8: 4, // waiting retry
  9: 5, // before retry
  5: 6, // errored
}

function taskActiveRank(state: number): number {
  return TASK_ACTIVE_RANK[state] ?? 7
}

export function sortActiveTasks<T extends { name: string; state: number }>(
  tasks: readonly T[],
): T[] {
  return tasks.slice().sort((a, b) => {
    const rank = taskActiveRank(a.state) - taskActiveRank(b.state)
    if (rank !== 0) {
      return rank
    }
    if (a.name === b.name) {
      return 0
    }
    return a.name > b.name ? 1 : -1
  })
}

const MEDIA_ACTIVE_RANK: Record<string, number> = {
  processing: 0,
  uploading: 1,
  downloading: 2,
  pending: 3,
  done: 4,
  failed: 4,
  cancelled: 4,
}

function mediaActiveRank(status: string): number {
  return MEDIA_ACTIVE_RANK[status] ?? 4
}

function createdAtMs(value?: string | null): number {
  if (!value) {
    return 0
  }
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? 0 : parsed
}

export function sortActiveMediaJobs<
  T extends { created_at?: string | null; status: string },
>(jobs: readonly T[]): T[] {
  return jobs.slice().sort((a, b) => {
    const rank = mediaActiveRank(a.status) - mediaActiveRank(b.status)
    if (rank !== 0) {
      return rank
    }
    return createdAtMs(a.created_at) - createdAtMs(b.created_at)
  })
}

const WATCHER_ACTIVE_RANK: Record<string, number> = {
  queued: 0,
  ready: 1,
  validating: 2,
  waiting: 3,
  paused: 3,
}

function watcherActiveRank(status: string): number {
  return WATCHER_ACTIVE_RANK[status] ?? 4
}

export function sortWatcherItems<T extends { status: string }>(
  items: readonly T[],
): T[] {
  return items
    .slice()
    .sort((a, b) => watcherActiveRank(a.status) - watcherActiveRank(b.status))
}

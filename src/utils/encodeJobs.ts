export function createCoalescedRunner(
  fn: () => Promise<void>,
): () => Promise<void> {
  let inFlight: Promise<void> | null = null
  return () => {
    if (inFlight) {
      return inFlight
    }
    inFlight = (async () => {
      try {
        await fn()
      } finally {
        inFlight = null
      }
    })()
    return inFlight
  }
}

export interface EncodeJobsQuery {
  page?: number
  pageSize?: number
  q?: string
}

export function encodeJobsPath(
  isAdmin: boolean,
  scope: "active" | "finished",
  query: EncodeJobsQuery = {},
): string {
  const base = isAdmin ? "/admin/encode/jobs" : "/fs/encode/jobs"
  const params = new URLSearchParams()
  params.set("scope", scope)
  if (scope === "finished") {
    if (query.page !== undefined) params.set("page", String(query.page))
    if (query.pageSize !== undefined) {
      params.set("page_size", String(query.pageSize))
    }
    if (query.q) params.set("q", query.q)
  }
  return `${base}?${params.toString()}`
}

export const CHUNK_RELOAD_WINDOW_MS = 10000

export function shouldReloadChunkError(
  now: number,
  lastReloadAt: number,
): boolean {
  return !lastReloadAt || now - lastReloadAt >= CHUNK_RELOAD_WINDOW_MS
}

const CHUNK_ERROR_PATTERNS = [
  "failed to fetch dynamically imported module",
  "error loading dynamically imported module",
  "importing a module script failed",
  "unable to preload css",
  "loading chunk",
]

export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  if (error.name === "ChunkLoadError") return true
  const message = error.message.toLowerCase()
  return CHUNK_ERROR_PATTERNS.some((pattern) => message.includes(pattern))
}

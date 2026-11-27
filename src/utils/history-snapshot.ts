export const MAX_HISTORY_ENTRIES = 30

export interface SanitizableObjStore {
  err: string
  state: number
  objs: Array<{ selected?: boolean }>
}

export function sanitizeHistoryObj<T extends SanitizableObjStore>(
  raw: T,
  fetchingMoreState: number,
  folderState: number,
): T {
  const cloned: T = JSON.parse(JSON.stringify(raw))
  cloned.err = ""
  if (cloned.state === fetchingMoreState) {
    cloned.state = folderState
  }
  if (Array.isArray(cloned.objs)) {
    for (const obj of cloned.objs) {
      if (obj && typeof obj === "object") {
        obj.selected = false
      }
    }
  }
  return cloned
}

export function getLruHistory<V>(
  map: Map<string, V>,
  key: string,
): V | undefined {
  if (!map.has(key)) {
    return undefined
  }
  const val = map.get(key) as V
  map.delete(key)
  map.set(key, val)
  return val
}

export function setLruHistory<V>(
  map: Map<string, V>,
  key: string,
  value: V,
  maxEntries = MAX_HISTORY_ENTRIES,
): void {
  if (map.has(key)) {
    map.delete(key)
  }
  map.set(key, value)
  while (map.size > maxEntries) {
    const oldestKey = map.keys().next().value
    if (oldestKey !== undefined) {
      map.delete(oldestKey)
    } else {
      break
    }
  }
}

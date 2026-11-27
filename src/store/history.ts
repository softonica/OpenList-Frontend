import { shouldKeepState, ObjStore, objStore, State } from "~/store/obj"
import { getGlobalPage, setGlobalPage } from "~/hooks"
import { encodePath } from "~/utils"
import {
  getLruHistory,
  sanitizeHistoryObj,
  setLruHistory,
} from "~/utils/history-snapshot"
import { createRequestSequence } from "~/utils/request-sequence"

interface History {
  obj: object
  page: number
  scroll: number
}

export const HistoryMap = new Map<string, History>()

const recoverSequence = createRequestSequence()

export const cancelRecovery = () => {
  recoverSequence.cancel()
}

const waitForNextFrame = () => {
  return new Promise((resolve) => setTimeout(resolve))
}

export const getHistoryKey = (path: string, page?: number) => {
  const pathname = encodePath(path)
  return page && page > 1 ? `${pathname}?page=${page}` : pathname
}

export const recordHistory = (path: string, page?: number) => {
  if (
    ![State.FetchingMore, State.Folder, State.File].includes(objStore.state)
  ) {
    return
  }
  const obj = sanitizeHistoryObj(objStore, State.FetchingMore, State.Folder)
  const key = getHistoryKey(path, page)
  const history = {
    obj,
    page: page ?? getGlobalPage(),
    scroll: window.scrollY,
  }
  setLruHistory(HistoryMap, key, history)
  console.log(`record history: [${key}]`)
}

export const recoverHistory = async (path: string, page?: number) => {
  const token = recoverSequence.next()
  const key = getHistoryKey(path, page)
  const history = getLruHistory(HistoryMap, key)
  if (!history || !recoverSequence.isCurrent(token)) return
  setGlobalPage(history.page)
  shouldKeepState() || ObjStore.setState(State.Initial)
  await waitForNextFrame()
  if (!recoverSequence.isCurrent(token)) return
  ObjStore.set(
    sanitizeHistoryObj(
      history.obj as typeof objStore,
      State.FetchingMore,
      State.Folder,
    ),
  )
  await waitForNextFrame()
  if (!recoverSequence.isCurrent(token)) return
  window.scroll({ top: history.scroll })
}

export const hasHistory = (path: string, page?: number) => {
  const key = getHistoryKey(path, page)
  return HistoryMap.has(key)
}

export const clearHistory = (path: string, page?: number) => {
  cancelRecovery()
  const key = getHistoryKey(path, page)
  if (hasHistory(path, page)) {
    HistoryMap.delete(key)
    console.log(`clear history: [${key}]`)
  }
}

document.addEventListener(
  "click",
  (e) => {
    let target = e.target as HTMLElement
    let link = target.closest("a")
    let path = link?.getAttribute("href")
    if (path && path.startsWith("/")) {
      clearHistory(decodeURIComponent(path))
    }
  },
  true,
)

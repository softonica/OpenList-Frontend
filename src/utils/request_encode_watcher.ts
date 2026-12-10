import type {
  EncodeWatcherItemsResponse,
  EncodeWatcherScanReport,
  EncodeWatcherStatus,
  EncodeWatcherUpsert,
} from "~/types/encodeWatcher"
import type { Resp } from "~/types"
import { r } from "./request"

export const getEncodeWatcher = async (): Promise<
  Resp<EncodeWatcherStatus>
> => {
  return (await r.get("/fs/encode/watcher")) as Resp<EncodeWatcherStatus>
}

export const putEncodeWatcher = async (
  body: EncodeWatcherUpsert,
): Promise<Resp<EncodeWatcherStatus>> => {
  return (await r.put("/fs/encode/watcher", body)) as Resp<EncodeWatcherStatus>
}

export const scanEncodeWatcher = async (): Promise<
  Resp<EncodeWatcherScanReport>
> => {
  return (await r.post(
    "/fs/encode/watcher/scan",
    {},
  )) as Resp<EncodeWatcherScanReport>
}

export const listEncodeWatcherItems = async (params?: {
  status?: string
  page?: number
  page_size?: number
}): Promise<Resp<EncodeWatcherItemsResponse>> => {
  return (await r.get("/fs/encode/watcher/items", {
    params,
  })) as Resp<EncodeWatcherItemsResponse>
}

export const retryEncodeWatcherItem = async (
  id: number,
): Promise<Resp<unknown>> => {
  return (await r.post(
    `/fs/encode/watcher/items/${id}/retry`,
    {},
  )) as Resp<unknown>
}

export const deleteEncodeWatcherItem = async (
  id: number,
): Promise<Resp<unknown>> => {
  return (await r.post(
    `/fs/encode/watcher/items/${id}/delete`,
    {},
  )) as Resp<unknown>
}

export const clearEncodeWatcherItems = async (): Promise<
  Resp<{ deleted: number }>
> => {
  return (await r.post("/fs/encode/watcher/clear-items", {})) as Resp<{
    deleted: number
  }>
}

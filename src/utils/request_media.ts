import type {
  MediaBatchMuxRequest,
  MediaBatchSubmitData,
  MediaBatchValidateResponse,
  MediaCapabilities,
  MediaDeleteClearResponse,
  MediaDemuxProbeResponse,
  MediaDemuxRequest,
  MediaJobDetail,
  MediaJobsListParams,
  MediaJobsResponse,
  MediaKind,
  MediaManualMuxRequest,
  MediaManualValidationResponse,
  MediaProbeResponse,
  MediaScanResponse,
  MediaStatus,
  MediaSubmitResponse,
} from "~/types/media"
import type { Resp } from "~/types"
import { r } from "./request"

function idempotencyConfig(idempotencyKey?: string) {
  return idempotencyKey
    ? { headers: { "Idempotency-Key": idempotencyKey } }
    : undefined
}

export const getMediaCapabilities = async (): Promise<
  Resp<MediaCapabilities>
> => {
  return (await r.get("/admin/media/capabilities")) as Resp<MediaCapabilities>
}

export const probeMedia = async (
  path: string,
): Promise<Resp<MediaProbeResponse>> => {
  return (await r.post("/admin/media/probe", {
    path,
  })) as Resp<MediaProbeResponse>
}

export const scanMuxFolder = async (
  src_dir: string,
): Promise<Resp<MediaScanResponse>> => {
  return (await r.post("/admin/media/mux/scan", {
    src_dir,
  })) as Resp<MediaScanResponse>
}

export const validateManualMux = async (
  req: MediaManualMuxRequest,
): Promise<Resp<MediaManualValidationResponse>> => {
  return (await r.post(
    "/admin/media/mux/validate",
    req,
  )) as Resp<MediaManualValidationResponse>
}

export const submitManualMux = async (
  req: MediaManualMuxRequest,
  idempotencyKey?: string,
): Promise<Resp<MediaSubmitResponse>> => {
  return (await r.post(
    "/admin/media/mux/jobs",
    req,
    idempotencyConfig(idempotencyKey),
  )) as Resp<MediaSubmitResponse>
}

export const validateBatchMux = async (
  req: MediaBatchMuxRequest,
): Promise<Resp<MediaBatchValidateResponse>> => {
  return (await r.post(
    "/admin/media/mux/validate-batch",
    req,
  )) as Resp<MediaBatchValidateResponse>
}

export const submitBatchMux = async (
  req: MediaBatchMuxRequest,
  idempotencyKey?: string,
): Promise<Resp<MediaBatchSubmitData>> => {
  return (await r.post(
    "/admin/media/mux/batch/jobs",
    req,
    idempotencyConfig(idempotencyKey),
  )) as Resp<MediaBatchSubmitData>
}

export const probeDemux = async (
  src_path: string,
  dst_dir?: string,
): Promise<Resp<MediaDemuxProbeResponse>> => {
  return (await r.post("/admin/media/demux/probe", {
    src_path,
    dst_dir: dst_dir ?? "",
  })) as Resp<MediaDemuxProbeResponse>
}

export const submitDemux = async (
  req: MediaDemuxRequest,
  idempotencyKey?: string,
): Promise<Resp<MediaSubmitResponse>> => {
  return (await r.post(
    "/admin/media/demux/jobs",
    req,
    idempotencyConfig(idempotencyKey),
  )) as Resp<MediaSubmitResponse>
}

export const listMediaJobs = async (
  params: MediaJobsListParams,
): Promise<Resp<MediaJobsResponse>> => {
  return (await r.get("/admin/media/jobs", {
    params,
  })) as Resp<MediaJobsResponse>
}

export const getMediaJob = async (
  id: string,
): Promise<Resp<MediaJobDetail>> => {
  return (await r.get(
    `/admin/media/jobs/${encodeURIComponent(id)}`,
  )) as Resp<MediaJobDetail>
}

export const cancelMediaJob = async (
  job_id: string,
): Promise<Resp<MediaJobDetail>> => {
  return (await r.post("/admin/media/jobs/cancel", {
    job_id,
  })) as Resp<MediaJobDetail>
}

export const retryMediaJob = async (
  job_id: string,
  idempotencyKey?: string,
): Promise<Resp<MediaSubmitResponse>> => {
  return (await r.post(
    "/admin/media/jobs/retry",
    { job_id },
    idempotencyConfig(idempotencyKey),
  )) as Resp<MediaSubmitResponse>
}

export const deleteMediaJobs = async (
  job_ids: string[],
): Promise<Resp<MediaDeleteClearResponse>> => {
  return (await r.post("/admin/media/jobs/delete", {
    job_ids,
  })) as Resp<MediaDeleteClearResponse>
}

export const clearMediaJobs = async (
  kind?: MediaKind,
  statuses?: MediaStatus[],
): Promise<Resp<MediaDeleteClearResponse>> => {
  return (await r.post("/admin/media/jobs/clear", {
    kind: kind ?? "",
    statuses: statuses ?? [],
  })) as Resp<MediaDeleteClearResponse>
}

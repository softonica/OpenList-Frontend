// 媒体库类型定义

export type MediaType = "video" | "music" | "image" | "book"

// 选集信息（路径合并模式下文件夹内的每个媒体文件）
export interface EpisodeInfo {
  file_name: string // 原始文件名（含扩展名）
  index: number // 序号，默认0，文件名开头有数字则取该数字
  title: string // 选集标题（去掉序号后的文件名，不含扩展名）
  season?: number // 季号，0/缺省表示未识别（按第 1 季展示）
}

export interface MediaItem {
  id: number
  created_at: string
  updated_at: string
  media_type: MediaType
  scan_path_id: number
  file_name: string
  file_size: number
  mime_type: string
  hidden: boolean
  // 刮削信息
  scraped_name: string
  description: string
  cover: string
  release_date: string
  rating: number
  genre: string
  authors: string // JSON数组字符串
  plot: string
  reviews: string
  external_id: string
  // 音乐
  album_name: string
  album_artist: string
  track_number: number
  duration: number
  lyrics: string
  // 视频
  video_type: string
  season: number
  episode: number
  // 书籍
  publisher: string
  isbn: string
  // 目录
  is_folder: boolean
  folder_path: string // 扫描根路径（恒定为扫描路径，与 file_name + album_name 组合唯一）
  episodes: string // 选集信息 JSON 字符串，格式：[{file_name,index,title},...]
  scraped_at: string | null
}

// 解析 episodes JSON 字符串。
// JSON 合法但不是数组（如 "{}"）时必须返回空数组：调用方会直接当列表用（.length / <For>），
// 非数组会让选集渲染或分页计算直接炸掉。
export function parseEpisodes(episodes: string): EpisodeInfo[] {
  if (!episodes) return []
  try {
    const parsed = JSON.parse(episodes)
    return Array.isArray(parsed) ? (parsed as EpisodeInfo[]) : []
  } catch {
    return []
  }
}

export interface AlbumInfo {
  album_name: string
  album_artist: string
  cover: string
  release_date: string
  track_count: number
  scan_path_id: number
}

export interface ArtistInfo {
  artist: string
  album_count: number
  track_count: number
  cover: string
  scan_path_id: number
}

/** 图片 EXIF 摘要（后端按需解析，字段为空表示该图没有对应信息） */
export interface MediaExif {
  available: boolean
  format?: string
  width?: number
  height?: number
  camera?: string
  lens?: string
  software?: string
  exposure?: string
  aperture?: string
  iso?: string
  focal_length?: string
  taken_at?: string
  latitude?: number
  longitude?: number
}

export interface MediaConfig {
  id?: number
  media_type: MediaType
  enabled: boolean
  last_scan_at: string | null
  last_scrape_at: string | null
  /** 该类型独立的刮削配置 JSON：store_thumbnail / thumbnail_mode / thumbnail_path */
  scraper_config?: string
}

// 扫描路径配置
export interface MediaScanPath {
  id?: number
  media_type: MediaType
  name: string
  path: string
  path_merge: boolean
  /**
   * 合并深度：0 = 自动；1 = 剧名（扫描根的直接子文件夹）下面的第一层作为条目
   * （如 /电视剧/群星/第一季、第二季），2 = 再往下一层。
   */
  merge_depth?: number
  type_tag: string // 类型标签：电影、电视剧等
  content_tags: string // 内容标签：喜剧、惊悚等（逗号分隔）
  enable_scrape: boolean
  last_scan_at: string | null
}

export interface MediaScanProgress {
  media_type: MediaType
  scan_path_id?: number
  running: boolean
  total: number
  done: number
  message: string
  error?: string
}

export interface MediaListQuery {
  media_type?: MediaType
  scan_path_id?: number
  page?: number
  page_size?: number
  order_by?: "name" | "date" | "size"
  order_dir?: "asc" | "desc"
  folder_path?: string
  keyword?: string
  type_tag?: string
  content_tag?: string
}

// 解析 authors JSON 字符串。
// 同样要求解析结果是数组：非法 JSON 或非数组都回退成原始字符串，
// 否则调用方拿到的不是 string[]，.slice / .join 会直接报错。
export function parseAuthors(authors: string): string[] {
  if (!authors) return []
  try {
    const parsed = JSON.parse(authors)
    if (Array.isArray(parsed)) {
      return parsed.map((a) => String(a))
    }
    return [authors]
  } catch {
    return [authors]
  }
}

// 格式化时长（秒 -> mm:ss）
export function formatDuration(seconds: number): string {
  if (!seconds) return "0:00"
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, "0")}`
}

// 获取媒体显示名称
export function getMediaName(item: MediaItem): string {
  return item.scraped_name || item.file_name || ""
}

/**
 * 是否为光盘镜像（.iso / 原盘）。
 *
 * 浏览器没有 UDF / ISO 9660 解复用能力，`<video>`、mediabunny、HLS 都读不了，
 * 只能交给本地播放器（VLC/PotPlayer）或先下载再挂载。扫描端仍会把 .iso 入库，
 * 所以界面要主动拦住「浏览器播放」，而不是让播放器报一个看不懂的错误。
 */
export function isDiscImage(name?: string | null): boolean {
  return /\.iso$/i.test((name ?? "").trim())
}

// 获取媒体文件的VFS路径（folder_path + "/" + file_name）
// 可选传入 episodeFileName 用于播放文件夹条目中的某个选集
export function getMediaFilePath(
  item: MediaItem,
  episodeFileName?: string,
): string {
  const folder = item.folder_path?.replace(/\/$/, "") ?? ""
  const fileName = episodeFileName ?? item.file_name ?? ""
  if (!fileName) return folder
  return `${folder}/${fileName}`
}

// 媒体类型标签
export const mediaTypeLabels: Record<MediaType, string> = {
  video: "影视",
  music: "音乐",
  image: "图片",
  book: "书籍",
}

// --- Media muxer/demuxer admin types (mirror server internal/mediajob JSON) ---

export type MediaKind = "mux" | "demux"
export type MediaMode = "manual" | "batch" | "demux"
export type MediaStatus =
  | "pending"
  | "downloading"
  | "processing"
  | "uploading"
  | "done"
  | "failed"
  | "cancelled"
export type MediaPhase =
  | "queued"
  | "downloading"
  | "probing"
  | "muxing"
  | "demuxing"
  | "verifying"
  | "uploading"
  | "publishing"

export interface MediaWarning {
  code: string
  message: string
  field?: string
}

export interface MediaOutputFile {
  path: string
  kind: string
  codec?: string
  stream_index?: number
  language?: string
  size?: number
  container?: string
  name?: string
}

export interface MediaSourceOutcome {
  path: string
  outcome: string
}

export interface MediaStreamInfo {
  index: number
  kind: string
  codec: string
  codec_long?: string
  profile?: string
  width?: number
  height?: number
  fps?: number
  pix_fmt?: string
  channels?: number
  channel_layout?: string
  sample_rate?: number
  duration_sec?: number
  bit_rate?: number
  attached_pic?: boolean
  language?: string
  title?: string
  default?: boolean
  forced?: boolean
  extractable: boolean
  not_extractable_reason?: string
}

export interface MediaSkippedStream {
  index: number
  kind: string
  codec: string
  reason: string
}

export interface MediaProbeResponse {
  path: string
  name: string
  size: number
  format_name?: string
  duration_sec?: number
  bit_rate?: number
  streams: MediaStreamInfo[]
  skipped_streams?: MediaSkippedStream[]
}

export interface MediaLimits {
  max_tracks: number
  max_batch_files: number
  max_batch_groups: number
  max_input_gb: number
  min_free_gb: number
  max_concurrent: number
  max_active_jobs: number
  max_queue: number
}

export interface MediaCapabilities {
  enabled: boolean
  available: boolean
  reason: string
  ffmpeg_version: string
  ffprobe_version: string
  encoders: Record<string, boolean>
  containers: string[]
  limits: MediaLimits
}

export interface MediaScannedFile {
  path: string
  name: string
  size: number
}

export interface MediaScanSidecar {
  path: string
  name: string
  kind: string
  language: string
  language_raw: string
  ext: string
}

export interface MediaScanGroup {
  base: string
  video: MediaScannedFile
  sidecars: MediaScanSidecar[]
  blocked: boolean
  block_reasons: string[]
  warnings: MediaWarning[]
}

export interface MediaUnmatchedItem {
  path: string
  name: string
  reason: string
  message: string
}

export interface MediaScanResponse {
  src_dir: string
  truncated: boolean
  scanned_files: number
  ignored_count: number
  groups: MediaScanGroup[]
  unmatched: MediaUnmatchedItem[]
}

export interface MediaVideoTrack {
  source_path: string
  stream_index: number
  trim_start_sec?: number | null
  trim_end_sec?: number | null
  mode?: string
  quality?: string
  language?: string
  title?: string
}

export interface MediaAudioTrack {
  source_path: string
  stream_index: number
  trim_start_sec?: number | null
  trim_end_sec?: number | null
  mode?: string
  codec?: string
  bitrate_kbps?: number
  language?: string
  title?: string
  default?: boolean
}

export interface MediaSubtitleTrack {
  source_path: string
  stream_index: number
  trim_start_sec?: number | null
  trim_end_sec?: number | null
  delay_ms?: number
  language?: string
  title?: string
  default?: boolean
  forced?: boolean
}

export interface MediaManualMuxRequest {
  video?: MediaVideoTrack | null
  audios: MediaAudioTrack[]
  subtitles?: MediaSubtitleTrack[]
  container?: string
  dst_dir: string
  dst_name?: string
  overwrite?: boolean
  delete_source?: boolean
}

export interface MediaBatchMuxRequest {
  src_dir: string
  dst_dir: string
  bases: string[]
  overwrite?: boolean
  delete_source?: boolean
}

export interface MediaDemuxRequest {
  src_path: string
  dst_dir: string
  overwrite?: boolean
  delete_source?: boolean
}

export interface MediaValidationIssue {
  code: string
  field?: string
  message: string
}

export interface MediaOutputPreviewStream {
  kind: string
  source_path?: string
  mode?: string
  codec?: string
  language?: string
}

export interface MediaOutputPreview {
  path: string
  container: string
  conflict: boolean
  streams: MediaOutputPreviewStream[]
}

export interface MediaManualValidationResponse {
  valid: boolean
  errors: MediaValidationIssue[]
  warnings: MediaWarning[]
  generated_video_track: boolean
  output?: MediaOutputPreview
}

export interface MediaBatchOutputPreview {
  path: string
  conflict: boolean
}

export interface MediaBatchValidateResult {
  base: string
  valid: boolean
  error_code: string
  error: string
  warnings: MediaWarning[]
  sidecar_count: number
  output?: MediaBatchOutputPreview
}

export interface MediaBatchValidateResponse {
  src_dir: string
  dst_dir: string
  results: MediaBatchValidateResult[]
}

export interface MediaBatchJobResult {
  base: string
  status: string
  job_id: string
  error_code: string
  error: string
}

export interface MediaBatchSubmitSummary {
  queued: number
  deduplicated: number
  rejected: number
}

export interface MediaBatchSubmitData {
  results: MediaBatchJobResult[]
  summary: MediaBatchSubmitSummary
}

export interface MediaDemuxOutput {
  stream_index: number
  kind: string
  codec: string
  language?: string
  name: string
  path: string
  container: string
}

export interface MediaUnsupportedStream {
  stream_index: number
  kind: string
  codec: string
  error_code: string
  message: string
}

export interface MediaDemuxPlan {
  target_name: string
  target_dir: string
  conflict: boolean
  atomic_publish_supported: boolean
  outputs: MediaDemuxOutput[]
  unsupported_streams: MediaUnsupportedStream[]
}

export interface MediaDemuxProbeResponse extends MediaProbeResponse {
  demux_plan?: MediaDemuxPlan
}

export interface MediaJobSummary {
  id: string
  kind: MediaKind
  mode: MediaMode
  status: MediaStatus
  phase: MediaPhase
  progress: number
  owner_id: string
  source_path: string
  source_paths: string[]
  dst_dir: string
  dst_name: string
  output_path: string
  outputs: MediaOutputFile[]
  warnings: MediaWarning[]
  retry_of: string
  error_code: string
  error: string
  source_outcomes: MediaSourceOutcome[]
  created_at: string
  started_at: string | null
  finished_at: string | null
  updated_at: string
}

export interface MediaJobDetail extends MediaJobSummary {
  request?: unknown
}

export interface MediaSubmitResponse {
  job: MediaJobDetail
  deduplicated: boolean
}

export interface MediaDeleteClearResponse {
  deleted: number
  errors: Record<string, string>
}

export interface MediaOverview {
  capacity: number
  counts: Partial<Record<MediaStatus, number>>
  active_total: number
}

export interface MediaJobsResponse {
  items: MediaJobSummary[]
  page: number
  page_size: number
  total: number
  overview: MediaOverview
}

export interface MediaJobsListParams {
  kind?: MediaKind
  status_group?: "active" | "finished" | "all"
  status?: MediaStatus
  q?: string
  sort?: "created_at" | "started_at" | "finished_at" | "status" | "name"
  order?: "asc" | "desc"
  page?: number
  page_size?: number
}

export interface EncodeWatcherProfile {
  video_codec?: string
  video_encoder?: "auto" | "nvenc" | "cpu"
  gpu_cq?: number
  crf?: number
  preset?: string
  tune?: string
  profile?: string
  pix_fmt?: string
  resolution?: string
  container?: string
  audio_mode?: string
  audio_langs?: string[]
  audio_codec?: string
  audio_bitrate?: string
  subtitle_mode?: string
  subtitle_langs?: string[]
  subtitle_min_lines?: number
  subtitle_charenc?: string
  keep_ass_style?: boolean
  font_family?: string
  font_size?: number
  font_outline?: number
  font_margin_v?: number
  font_file?: string
  hdr_policy?: string
  threads?: number
  delete_source?: boolean
  overwrite?: boolean
}

export interface EncodeWatcherStatus {
  enabled: boolean
  input_dir: string
  output_dir: string
  extensions: string
  recursive: boolean
  max_depth: number
  auto_enabled: boolean
  paused_reason?: string | null
  last_scan_at?: string | null
  last_error?: string | null
  next_scan_at?: string | null
  profile: EncodeWatcherProfile
  counts: Record<string, number>
}

export interface EncodeWatcherItem {
  id: number
  source_path: string
  source_size: number
  source_mtime: number
  status: string
  stable_count: number
  attempts: number
  job_id?: string | null
  job_status?: string | null
  output_path?: string | null
  last_error?: string | null
  created_at: string
  updated_at: string
}

export interface EncodeWatcherItemsResponse {
  items: EncodeWatcherItem[]
  total: number
  page: number
  page_size: number
}

export interface EncodeWatcherScanReport {
  scanned: number
  ready: number
  blocked: number
  paused_reason?: string | null
  status?: EncodeWatcherStatus
}

export interface EncodeWatcherUpsert {
  input_dir: string
  output_dir: string
  extensions: string[]
  recursive: boolean
  max_depth: number
  auto_enabled: boolean
  profile: EncodeWatcherProfile
}

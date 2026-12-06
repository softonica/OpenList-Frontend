export type EncodeStatus =
  | "pending"
  | "downloading"
  | "encoding"
  | "paused"
  | "uploading"
  | "done"
  | "failed"
  | "cancelled"

export interface EncodeProfile {
  video_codec?: string
  crf?: number
  preset?: string
  container?: string
  resolution?: string
  audio_mode?: string
  audio_codec?: string
  audio_bitrate?: string
  subtitle_mode?: string
  delete_source?: boolean
  overwrite?: boolean
}

export interface EncodeJob {
  id: string
  status: EncodeStatus
  source_path: string
  progress: number
  eta: number
  created_at: string
  owner_id?: string
  dst_dir?: string
  dst_name?: string
  output_path?: string
  profile?: EncodeProfile
  threads_requested?: number
  threads_effective?: number
  speed?: string
  error_code?: string
  error?: string
  source_outcome?: string
  started_at?: string
  finished_at?: string
  paused_at?: string
  media_duration_sec?: number
  source_width?: number
  source_height?: number
  source_fps?: number
  source_bytes?: number
  target_width?: number
  target_height?: number
  frames_done?: number
  fps?: number
  output_bytes?: number
}

export interface EncodeOverview {
  capacity: number
  pause_supported: boolean
  counts: Partial<Record<EncodeStatus, number>>
  active_total: number
}

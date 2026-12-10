export interface ManageRole {
  id: number
  name: string
  permission: number
  /** per-role default storage quota in bytes (absent for roles without one) */
  storage_quota?: number | null
  /** per-role daily share-download bandwidth in bytes */
  bandwidth_daily?: number | null
  /** per-role base folder; new self-registered users get "<username>-<id>" created inside */
  base_dir?: string | null
}

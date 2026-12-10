export enum UserRole {
  GENERAL,
  GUEST,
  ADMIN,
  MINIMAX,
  PERTAMAX,
}

export interface User {
  id: number
  username: string
  password: string
  base_path: string
  role: UserRole
  permission: number
  sso_id: string
  disabled: boolean
  allow_ldap: boolean
  storage_quota?: number
  storage_used?: number
  /** own mask OR role mask (admin responses / me) — what the user can actually do */
  effective_permission?: number
  // otp: boolean;
}

export const UserPermissions = [
  "see_hides",
  "access_without_password",
  "offline_download",
  "write_content",
  "rename",
  "move",
  "copy",
  "delete",
  "webdav_read",
  "webdav_manage",
  "ftp_read",
  "ftp_manage",
  "read_archives",
  "decompress",
  "share",
  "customize_share_id",
] as const

// Helper: some cores (v3.x) return role as array [2] instead of number 2.
// Normalize to a single number for comparison.
const normalizeRole = (role: unknown): number => {
  if (Array.isArray(role)) return role.length > 0 ? Math.max(...role) : 0
  return typeof role === "number" ? role : 0
}

export const UserMethods = {
  is_guest: (user: User) => normalizeRole(user.role) === UserRole.GUEST,
  is_admin: (user: User) => normalizeRole(user.role) === UserRole.ADMIN,
  is_general: (user: User) => {
    // "general-like": any non-guest, non-admin role (GENERAL, MINIMAX, PERTAMAX).
    // The Minimax/Pertamax tiers differ from General only in daily bandwidth
    // quota; for UI access they behave as general users.
    const r = normalizeRole(user.role)
    return r !== UserRole.GUEST && r !== UserRole.ADMIN
  },
  can: (user: User, permission: number) => {
    return ((user.permission >> permission) & 1) == 1
  },
  // can_see_hides: (user: User) =>
  //   UserMethods.is_admin(user) || (user.permission & 1) == 1,
  // can_access_without_password: (user: User) =>
  //   UserMethods.is_admin(user) || ((user.permission >> 1) & 1) == 1,
  // can_offline_download_tasks: (user: User) =>
  //   UserMethods.is_admin(user) || ((user.permission >> 2) & 1) == 1,
  // can_write: (user: User) =>
  //   UserMethods.is_admin(user) || ((user.permission >> 3) & 1) == 1,
  // can_rename: (user: User) =>
  //   UserMethods.is_admin(user) || ((user.permission >> 4) & 1) == 1,
  // can_move: (user: User) =>
  //   UserMethods.is_admin(user) || ((user.permission >> 5) & 1) == 1,
  // can_copy: (user: User) =>
  //   UserMethods.is_admin(user) || ((user.permission >> 6) & 1) == 1,
  // can_remove: (user: User) =>
  //   UserMethods.is_admin(user) || ((user.permission >> 7) & 1) == 1,
  // can_webdav_read: (user: User) =>
  //   UserMethods.is_admin(user) || ((user.permission >> 8) & 1) == 1,
  // can_webdav_manage: (user: User) =>
  //   UserMethods.is_admin(user) || ((user.permission >> 9) & 1) == 1,
}

import { createSignal } from "solid-js"
import { User, UserMethods, UserPermissions } from "~/types"

export type Me = User & { otp: boolean }
const [me, _setMe] = createSignal<Me>({} as Me)

// Normalize role from core: some cores (e.g. v3.62) return role as array [2] instead of number 2.
// Also handle nested permission arrays. Always store as the frontend expects (single number).
export const setMe = (val: Me) => {
  if (val) {
    const raw = val as any
    if (Array.isArray(raw.role)) {
      raw.role = raw.role.length > 0 ? Math.max(...raw.role) : 0
    }
    if (
      raw.permission == null &&
      Array.isArray(raw.permissions) &&
      raw.permissions.length > 0
    ) {
      raw.permission = raw.permissions[0]?.permission ?? 0
    }
  }
  _setMe(val)
}

type Permission = (typeof UserPermissions)[number]
export const userCan = (p: Permission) => {
  const u = me()
  return UserMethods.can(u, UserPermissions.indexOf(p))
}

export { me }

import streamSaver from "streamsaver"
import { joinBase } from "./path"
import { me } from "~/store"
import { UserMethods } from "~/types"

streamSaver.mitm = joinBase("streamer", "mitm.html")

// Downloads should be performed as an authenticated fetch when the current user
// is an admin, so the OpenList backend can identify them and waive any download
// rate limit (max_client_download_speed / max_server_download_speed).
const shouldAuthDownload = () =>
  UserMethods.is_admin(me()) && !!localStorage.getItem("token")

/**
 * openDownload triggers a file download for the given URL.
 *
 * For admins it fetches the URL with the Authorization header and streams the
 * response body straight to disk (via streamSaver), so the same-origin OpenList
 * server sees the admin identity and exempts the transfer from rate limiting.
 * The browser strips the Authorization header on cross-origin redirects, so the
 * token is never forwarded to a third-party cloud — only OpenList reads it.
 *
 * For everyone else it falls back to a plain navigation (window.open), keeping
 * the native redirect / browser-download behaviour unchanged.
 */
export async function openDownload(url: string, filename: string) {
  if (!shouldAuthDownload()) {
    window.open(url, "_blank")
    return
  }
  const token = localStorage.getItem("token") || ""
  try {
    const res = await fetch(url, {
      headers: { Authorization: token },
      redirect: "follow",
    })
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
    const sizeHeader = Number(res.headers.get("Content-Length"))
    const fileStream = streamSaver.createWriteStream(filename, {
      size:
        Number.isFinite(sizeHeader) && sizeHeader > 0 ? sizeHeader : undefined,
    })
    await res.body.pipeTo(fileStream)
  } catch (e) {
    console.warn(
      "[openDownload] authenticated stream failed, falling back to navigation:",
      e,
    )
    window.open(url, "_blank")
  }
}

/**
 * authFetchHeaders returns the headers to attach to a fetch-based download when
 * the current user is admin (empty otherwise). For code paths that already do
 * their own fetch + streaming (e.g. the ZIP package download).
 */
export function authFetchHeaders(): Record<string, string> {
  if (shouldAuthDownload()) {
    return { Authorization: localStorage.getItem("token") || "" }
  }
  return {}
}

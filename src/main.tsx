/* @refresh reload */
import { Router } from "@solidjs/router"
import { render } from "solid-js/web"

import { Index } from "./app"
import { shouldReloadChunkError } from "./app/chunkError"

declare global {
  interface Window {
    [key: string]: any
  }
}

declare module "solid-js" {
  namespace JSX {
    interface CustomEvents extends HTMLElementEventMap {}
    interface CustomCaptureEvents extends HTMLElementEventMap {}
  }
}

window.addEventListener("vite:preloadError", () => {
  const now = Date.now()
  const last = Number(sessionStorage.getItem("__chunk_reload_at") || 0)
  if (shouldReloadChunkError(now, last)) {
    sessionStorage.setItem("__chunk_reload_at", String(now))
    window.location.reload()
  }
})

render(
  () => (
    <Router>
      <Index />
    </Router>
  ),
  document.getElementById("root") as HTMLElement,
)

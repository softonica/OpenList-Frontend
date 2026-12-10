/* @refresh reload */
import { Router } from "@solidjs/router"
import { render } from "solid-js/web"

import { Index } from "./app"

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
  const last = Number(sessionStorage.getItem("__chunk_reload_at") || 0)
  if (!last || Date.now() - last > 10000) {
    sessionStorage.setItem("__chunk_reload_at", String(Date.now()))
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

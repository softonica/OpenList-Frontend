import { HopeProvider, NotificationsProvider } from "@hope-ui/solid"
import { ErrorBoundary, Suspense } from "solid-js"
import { Error, FullScreenLoading } from "~/components"
import App from "./App"
import { ChunkErrorFallback } from "./ChunkErrorFallback"
import { isChunkLoadError } from "./chunkError"
import { globalStyles, theme } from "./theme"

// One-time migration: reset color mode so new dark default takes effect
const COLOR_VERSION_KEY = "color-version"
const CURRENT_COLOR_VERSION = "2"
if (localStorage.getItem(COLOR_VERSION_KEY) !== CURRENT_COLOR_VERSION) {
  localStorage.removeItem("hope-ui-color-mode")
  localStorage.setItem(COLOR_VERSION_KEY, CURRENT_COLOR_VERSION)
}

const Index = () => {
  globalStyles()
  return (
    <HopeProvider config={theme}>
      <ErrorBoundary
        fallback={(err) => {
          console.error("error", err)
          if (isChunkLoadError(err)) {
            return <ChunkErrorFallback h="100vh" />
          }
          return <Error msg={`System error: ${err}`} h="100vh" />
        }}
      >
        <NotificationsProvider duration={3000}>
          <Suspense fallback={<FullScreenLoading />}>
            <App />
          </Suspense>
        </NotificationsProvider>
      </ErrorBoundary>
    </HopeProvider>
  )
}

export { Index }

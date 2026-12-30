import { Grid, HStack, VStack } from "@hope-ui/solid"
import { createMemo, ErrorBoundary, Show, Suspense } from "solid-js"
import { Dynamic } from "solid-js/web"
import { Error, FullLoading, SelectWrapper } from "~/components"
import { objStore } from "~/store"
import { useRouter } from "~/hooks"
import { ChunkErrorFallback } from "~/app/ChunkErrorFallback"
import { isChunkLoadError } from "~/app/chunkError"
import { Download } from "../previews/download"
import { OpenWith } from "./open-with"
import { DetailSidebar } from "./DetailSidebar"
import { getPreviews } from "../previews"

const File = () => {
  const { searchParams, setSearchParams } = useRouter()
  const previews = getPreviews({ ...objStore.obj, provider: objStore.provider })
  const cur = createMemo(() => {
    if (!previews.length) return undefined
    const selected = searchParams["preview"]
    if (selected) {
      const found = previews.find((item) => item.key === selected)
      if (found) return found
    }
    return previews[0]
  })

  return (
    <Grid
      w="$full"
      templateColumns={{
        "@initial": "1fr",
        "@lg": "minmax(0, 1fr) 300px",
      }}
      gap="$2"
      alignItems="stretch"
    >
      <Show when={previews.length > 1} fallback={<Download openWith />}>
        <VStack w="$full" spacing="$2" minW="0" h="$full">
          <HStack w="$full" spacing="$2">
            <SelectWrapper
              alwaysShowBorder
              value={cur()?.key || ""}
              onChange={(key) => {
                setSearchParams({ preview: key }, { replace: true })
              }}
              options={previews.map((item) => ({
                value: item.key,
                label: item.name,
              }))}
            />
            <OpenWith />
          </HStack>
          <ErrorBoundary
            fallback={(err) =>
              isChunkLoadError(err) ? (
                <ChunkErrorFallback />
              ) : (
                <Error msg={String(err)} />
              )
            }
          >
            <Suspense fallback={<FullLoading />}>
              <Dynamic component={cur()?.component} />
            </Suspense>
          </ErrorBoundary>
        </VStack>
      </Show>
      <DetailSidebar />
    </Grid>
  )
}

export default File

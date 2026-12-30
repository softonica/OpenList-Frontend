import { Button } from "@hope-ui/solid"
import { Error } from "~/components"
import { useT } from "~/hooks"

export const ChunkErrorFallback = (props: { h?: string }) => {
  const t = useT()
  return (
    <Error
      msg={t("home.chunk_load_failed")}
      h={props.h ?? "$full"}
      actions={
        <Button colorScheme="primary" onClick={() => window.location.reload()}>
          {t("home.chunk_load_retry")}
        </Button>
      }
    />
  )
}

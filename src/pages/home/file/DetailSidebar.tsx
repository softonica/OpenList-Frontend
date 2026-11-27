import {
  Box,
  Button,
  HStack,
  Icon,
  Image,
  Text,
  VStack,
  useColorModeValue,
} from "@hope-ui/solid"
import {
  Show,
  createEffect,
  createMemo,
  createResource,
  createSignal,
  onCleanup,
  type JSXElement,
} from "solid-js"
import { BsLink45deg } from "solid-icons/bs"
import { useCopyLink, useLink, useRouter, useT } from "~/hooks"
import { getMainColor, objStore } from "~/store"
import { api, ext, formatDate, getFileSize } from "~/utils"
import { getIconByObj } from "~/utils/icon"
import { ObjType } from "~/types"
import QRCode from "qrcode"

const typeLabel = (obj: { type: number; name: string }): string => {
  switch (obj.type) {
    case ObjType.IMAGE:
      return "Image"
    case ObjType.VIDEO:
      return "Video"
    case ObjType.AUDIO:
      return "Audio"
    case ObjType.TEXT:
      return "Text"
    case ObjType.FOLDER:
      return "Folder"
    default: {
      const e = ext(obj.name)
      return e ? e.toUpperCase() : "File"
    }
  }
}

const DetailRow = (props: {
  label: string
  value: JSXElement
  mono?: boolean
}) => (
  <HStack
    w="$full"
    justifyContent="space-between"
    alignItems="baseline"
    gap="$3"
    minW="0"
  >
    <Text
      as="span"
      color="$neutral10"
      fontSize="$sm"
      fontWeight="$semibold"
      css={{ whiteSpace: "nowrap" }}
    >
      {props.label}
    </Text>
    <Text
      as="span"
      fontSize="$sm"
      fontWeight="$bold"
      textAlign="right"
      css={{ wordBreak: "break-all" }}
      fontFamily={props.mono ? "$mono" : undefined}
      minW="0"
    >
      {props.value}
    </Text>
  </HStack>
)

const Section = (props: { title?: string; children: JSXElement }) => (
  <Box w="$full" borderBottomWidth="1px" borderBottomColor="$neutral6" pb="$3">
    <Show when={props.title}>
      <Text
        as="h5"
        fontSize="$xs"
        textTransform="uppercase"
        letterSpacing="$wide"
        color="$neutral10"
        fontWeight="$bold"
        mb="$2_5"
      >
        {props.title}
      </Text>
    </Show>
    <VStack alignItems="stretch" spacing="$2" minW="0">
      {props.children}
    </VStack>
  </Box>
)

export const DetailSidebar = () => {
  const t = useT()
  const { copyCurrentRawLink } = useCopyLink()
  const { currentObjLink } = useLink()
  const [qrUrl, setQrUrl] = createSignal("")
  createEffect(() => {
    const link = currentObjLink()
    let cancelled = false
    onCleanup(() => {
      cancelled = true
    })
    QRCode.toDataURL(link, {
      type: "image/jpeg",
      scale: 4,
    })
      .then((url) => {
        if (!cancelled) setQrUrl(url)
      })
      .catch(() => {
        if (!cancelled) setQrUrl("")
      })
  })
  const { isShare, pathname } = useRouter()
  const shareSid = createMemo(() => {
    if (!isShare()) return undefined
    const m = pathname().match(/^\/@s\/([^/]+)/)
    return m ? m[1] : undefined
  })
  const [quota] = createResource(
    shareSid,
    async (
      id: string,
    ): Promise<{ used_bytes: number; limit_bytes: number } | undefined> => {
      try {
        const resp = await fetch(`${api}/sq/${id}`)
        const j = await resp.json()
        if (j && j.code === 200) return j.data
      } catch {
        /* ignore — quota indicator is optional */
      }
      return undefined
    },
  )
  const sidebarBg = useColorModeValue("$neutral2", "$neutral3")
  return (
    <VStack
      class="detail-sidebar"
      w="$full"
      h="$full"
      minW="0"
      bg={sidebarBg()}
      spacing="$3"
      p="$4"
      alignItems="stretch"
      borderWidth="1px"
      borderColor="$neutral6"
      borderRadius="$lg"
      overflow="hidden"
    >
      <Section title={t("home.preview.file_information")}>
        <DetailRow
          label={t("home.obj.type")}
          value={
            <HStack spacing="$1_5" display="inline-flex" alignItems="center">
              <Icon
                color={getMainColor()}
                boxSize="$4"
                as={getIconByObj(objStore.obj)}
              />
              <Box as="span">{typeLabel(objStore.obj)}</Box>
            </HStack>
          }
        />
        <DetailRow
          label={t("home.obj.size")}
          value={getFileSize(objStore.obj.size)}
        />
        <DetailRow
          label={t("home.obj.created")}
          value={formatDate(objStore.obj.created)}
        />
        <DetailRow
          label={t("home.obj.modified")}
          value={formatDate(objStore.obj.modified)}
        />
      </Section>

      <Show when={quota()}>
        {(q) => (
          <Section title={t("home.preview.bandwidth_today")}>
            <DetailRow
              label={t("home.preview.used")}
              value={
                q().limit_bytes > 0
                  ? `${getFileSize(q().used_bytes)} / ${getFileSize(q().limit_bytes)}`
                  : `${getFileSize(q().used_bytes)} / ${t("home.preview.unlimited")}`
              }
            />
            <Show when={q().limit_bytes > 0}>
              <Box
                w="$full"
                h="$3"
                bg="$neutral6"
                borderRadius="$sm"
                overflow="hidden"
              >
                <Box
                  h="$full"
                  borderRadius="$sm"
                  bg={
                    q().used_bytes / q().limit_bytes > 0.9
                      ? "$danger9"
                      : getMainColor()
                  }
                  w={`${Math.min(100, (q().used_bytes / q().limit_bytes) * 100)}%`}
                />
              </Box>
            </Show>
          </Section>
        )}
      </Show>

      <Section title={t("home.preview.qr_download")}>
        <HStack spacing="$4" alignItems="center">
          <Show
            when={qrUrl()}
            fallback={
              <Box w="140px" h="140px" bg="$neutral6" borderRadius="$md" />
            }
          >
            <Image
              src={qrUrl()}
              boxSize="140px"
              borderRadius="$md"
              alt="QR Code"
              objectFit="cover"
              bg="white"
              p="$1"
            />
          </Show>
          <Text fontSize="$xs" color="$neutral10" lineHeight="$tall" minW="0">
            {t("home.preview.scan_to_download")}
          </Text>
        </HStack>
      </Section>

      <Box mt="auto" w="$full">
        <Button
          colorScheme="primary"
          variant="subtle"
          w="$full"
          leftIcon={<BsLink45deg />}
          onClick={() => copyCurrentRawLink(true)}
        >
          {t("home.toolbar.copy_link")}
        </Button>
      </Box>
    </VStack>
  )
}

export default DetailSidebar

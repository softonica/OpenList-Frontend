import {
  Box,
  Button,
  Checkbox,
  HStack,
  Icon,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Spinner,
  Text,
  VStack,
} from "@hope-ui/solid"
import { TbFile, TbFolder } from "solid-icons/tb"
import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js"
import { useT } from "~/hooks"
import { password } from "~/store"
import type { Obj } from "~/types"
import { ext, fsList, getFileSize, notify, pathJoin } from "~/utils"
import {
  MEDIA_AUDIO_EXTS,
  MEDIA_SUBTITLE_EXTS,
  MEDIA_VIDEO_EXTS,
} from "~/utils/mediaFormat"

export type MediaFilePickerRole = "video" | "audio" | "subtitle" | "demux"

export interface MediaFilePickerProps {
  opened: boolean
  onClose: () => void
  onSelect: (paths: string[]) => void
  role: MediaFilePickerRole
  multiple?: boolean
  title?: string
}

// Server-side staging/backup entries use this reserved prefix; they must
// never be listed or selectable (see spec section 7.2).
const RESERVED_PREFIX = ".openlist-media."

const isReservedName = (name: string) => name.startsWith(RESERVED_PREFIX)

const isReservedPath = (path: string) =>
  path.split("/").some((segment) => isReservedName(segment))

const normalizeDirPath = (path: string) => {
  const trimmed = path.trim()
  if (!trimmed || trimmed === "/") {
    return "/"
  }
  const withRoot = trimmed.startsWith("/") ? trimmed : `/${trimmed}`
  return withRoot.length > 1 ? withRoot.replace(/\/+$/, "") : withRoot
}

export const MediaFilePicker = (props: MediaFilePickerProps) => {
  const t = useT()
  const [currentPath, setCurrentPath] = createSignal("/")
  const [pathInput, setPathInput] = createSignal("/")
  const [items, setItems] = createSignal<Obj[]>([])
  const [selected, setSelected] = createSignal<string[]>([])
  const [loading, setLoading] = createSignal(false)
  const [error, setError] = createSignal<string>()

  let loadSeq = 0

  const load = async (path: string) => {
    const seq = ++loadSeq
    setLoading(true)
    setError(undefined)
    try {
      const resp = await fsList(path, password(), 1, 0, false)
      if (seq !== loadSeq) {
        return
      }
      if (resp.code !== 200) {
        throw new Error(resp.message || t("manage.media_picker.load_failed"))
      }
      setItems(resp.data?.content ?? [])
    } catch (e) {
      if (seq !== loadSeq) {
        return
      }
      const message =
        e instanceof Error && e.message
          ? e.message
          : t("manage.media_picker.load_failed")
      setItems([])
      setError(message)
      notify.error(message)
    } finally {
      if (seq === loadSeq) {
        setLoading(false)
      }
    }
  }

  // Reset selection and start at the root every time the modal opens so a
  // previous pick can never leak into the next one.
  createEffect(
    on(
      () => props.opened,
      (opened) => {
        if (!opened) {
          return
        }
        setCurrentPath("/")
        setPathInput("/")
        setSelected([])
        setItems([])
        setError(undefined)
        void load("/")
      },
    ),
  )

  const allowedExts = createMemo<ReadonlySet<string> | undefined>(() => {
    switch (props.role) {
      case "video":
        return MEDIA_VIDEO_EXTS
      case "audio":
        return MEDIA_AUDIO_EXTS
      case "subtitle":
        return MEDIA_SUBTITLE_EXTS
      default:
        // Demux accepts any media container; no strict extension filter.
        return undefined
    }
  })

  const allowsFile = (item: Obj) => {
    if (item.is_dir || isReservedName(item.name)) {
      return false
    }
    const allowed = allowedExts()
    return !allowed || allowed.has(ext(item.name).toLowerCase())
  }

  const visibleItems = createMemo<Obj[]>(() =>
    items()
      .filter((item) => !isReservedName(item.name))
      .filter((item) => item.is_dir || allowsFile(item))
      .slice()
      .sort((a, b) =>
        a.is_dir === b.is_dir
          ? a.name.localeCompare(b.name)
          : a.is_dir
            ? -1
            : 1,
      ),
  )

  const isValidSelectedPath = (path: string) => {
    if (isReservedPath(path)) {
      return false
    }
    const allowed = allowedExts()
    return !allowed || allowed.has(ext(path).toLowerCase())
  }

  const validSelected = createMemo(() =>
    selected().filter((path) => isValidSelectedPath(path)),
  )

  const navigate = (path: string) => {
    const target = normalizeDirPath(path)
    // In single-select mode the selection must not invisibly survive into
    // another folder; multiple mode intentionally keeps cross-folder picks.
    if (!props.multiple) {
      setSelected([])
    }
    setCurrentPath(target)
    setPathInput(target)
    void load(target)
  }

  const openFolder = (item: Obj) => {
    navigate(pathJoin(currentPath(), item.name))
  }

  const toggleFile = (path: string) => {
    if (props.multiple) {
      setSelected((prev) =>
        prev.includes(path)
          ? prev.filter((candidate) => candidate !== path)
          : [...prev, path],
      )
    } else {
      setSelected((prev) => (prev.includes(path) ? [] : [path]))
    }
  }

  const crumbs = createMemo(() => {
    const result: { label: string; path: string }[] = [
      { label: t("manage.media_picker.root"), path: "/" },
    ]
    let acc = ""
    for (const segment of currentPath().split("/").filter(Boolean)) {
      acc += `/${segment}`
      result.push({ label: segment, path: acc })
    }
    return result
  })

  const confirm = () => {
    const paths = validSelected()
    if (paths.length === 0) {
      return
    }
    props.onSelect([...paths])
    props.onClose()
  }

  const title = () =>
    props.title ?? t(`manage.media_picker.title_${props.role}`)

  return (
    <Modal size="xl" opened={props.opened} onClose={props.onClose}>
      <ModalOverlay />
      <ModalContent>
        <ModalCloseButton aria-label={t("manage.media_picker.close")} />
        <ModalHeader>{title()}</ModalHeader>
        <ModalBody>
          <VStack w="$full" alignItems="stretch" spacing="$3">
            <Text fontSize="$sm" color="$neutral11">
              {t(`manage.media_picker.hint_${props.role}`)}
            </Text>

            <HStack w="$full" spacing="$2">
              <Input
                aria-label={t("manage.media_picker.path_label")}
                value={pathInput()}
                onInput={(e) => setPathInput(e.currentTarget.value)}
                onKeyDown={(e: KeyboardEvent) => {
                  if (e.key === "Enter") {
                    navigate(pathInput())
                  }
                }}
              />
              <Button
                size="sm"
                colorScheme="accent"
                aria-label={t("manage.media_picker.go")}
                onClick={() => navigate(pathInput())}
              >
                {t("manage.media_picker.go")}
              </Button>
            </HStack>

            <nav aria-label={t("manage.media_picker.breadcrumb_label")}>
              <HStack spacing="$1" flexWrap="wrap" alignItems="center">
                <For each={crumbs()}>
                  {(crumb, index) => (
                    <>
                      <Show when={index() > 0}>
                        <Text fontSize="$sm" color="$neutral10">
                          /
                        </Text>
                      </Show>
                      <Button
                        size="xs"
                        variant="ghost"
                        colorScheme="neutral"
                        aria-current={
                          index() === crumbs().length - 1 ? "page" : undefined
                        }
                        aria-label={crumb.path}
                        title={crumb.path}
                        onClick={() => navigate(crumb.path)}
                      >
                        {crumb.label}
                      </Button>
                    </>
                  )}
                </For>
              </HStack>
            </nav>

            <Box
              w="$full"
              css={{ maxHeight: "420px", overflowY: "auto" }}
              aria-live="polite"
            >
              <Show
                when={!loading()}
                fallback={
                  <HStack spacing="$2" p="$3" alignItems="center">
                    <Spinner size="sm" />
                    <Text fontSize="$sm" color="$neutral11">
                      {t("manage.media_picker.loading")}
                    </Text>
                  </HStack>
                }
              >
                <Show
                  when={!error()}
                  fallback={
                    <VStack spacing="$2" alignItems="flex-start" p="$2">
                      <Text
                        fontSize="$sm"
                        color="$danger11"
                        role="alert"
                        css={{ wordBreak: "break-word" }}
                      >
                        {t("manage.media_picker.load_failed")}: {error()}
                      </Text>
                      <Button
                        size="xs"
                        colorScheme="accent"
                        onClick={() => void load(currentPath())}
                      >
                        {t("manage.media_picker.retry")}
                      </Button>
                    </VStack>
                  }
                >
                  <Show
                    when={visibleItems().length > 0}
                    fallback={
                      <Text fontSize="$sm" color="$neutral11" p="$2">
                        {t("manage.media_picker.empty")}
                      </Text>
                    }
                  >
                    <VStack w="$full" alignItems="stretch" spacing="$1">
                      <For each={visibleItems()}>
                        {(item) => {
                          const fullPath = () =>
                            pathJoin(currentPath(), item.name)
                          return (
                            <Show
                              when={item.is_dir}
                              fallback={
                                <HStack
                                  w="$full"
                                  spacing="$2"
                                  alignItems="center"
                                  minW="0"
                                >
                                  <Checkbox
                                    aria-label={t(
                                      "manage.media_picker.select_file",
                                      { name: item.name },
                                    )}
                                    checked={selected().includes(fullPath())}
                                    onChange={() => toggleFile(fullPath())}
                                  />
                                  <Icon
                                    as={TbFile}
                                    color="$neutral10"
                                    flexShrink={0}
                                  />
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    flex="1"
                                    minW="0"
                                    css={{
                                      justifyContent: "flex-start",
                                    }}
                                    aria-label={t(
                                      "manage.media_picker.select_file",
                                      { name: item.name },
                                    )}
                                    title={item.name}
                                    onClick={() => toggleFile(fullPath())}
                                  >
                                    <Text
                                      fontSize="$sm"
                                      css={{
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {item.name}
                                    </Text>
                                  </Button>
                                  <Text
                                    fontSize="$xs"
                                    color="$neutral10"
                                    flexShrink={0}
                                  >
                                    {getFileSize(item.size)}
                                  </Text>
                                </HStack>
                              }
                            >
                              <HStack
                                w="$full"
                                spacing="$2"
                                alignItems="center"
                                minW="0"
                              >
                                <Box w="24px" flexShrink={0} />
                                <Icon
                                  as={TbFolder}
                                  color="$warning9"
                                  flexShrink={0}
                                />
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  flex="1"
                                  minW="0"
                                  css={{
                                    justifyContent: "flex-start",
                                  }}
                                  aria-label={t(
                                    "manage.media_picker.open_folder",
                                    { name: item.name },
                                  )}
                                  title={item.name}
                                  onClick={() => openFolder(item)}
                                >
                                  <Text
                                    fontSize="$sm"
                                    css={{
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {item.name}
                                  </Text>
                                </Button>
                              </HStack>
                            </Show>
                          )
                        }}
                      </For>
                    </VStack>
                  </Show>
                </Show>
              </Show>
            </Box>

            <Show when={validSelected().length > 0}>
              <VStack w="$full" alignItems="flex-start" spacing="$1">
                <Text fontSize="$xs" color="$neutral11" aria-live="polite">
                  {t("manage.media_picker.selected_count", {
                    count: validSelected().length,
                  })}
                </Text>
                <Box w="$full" css={{ maxHeight: "96px", overflowY: "auto" }}>
                  <VStack alignItems="flex-start" spacing="0">
                    <For each={validSelected()}>
                      {(path) => (
                        <Text
                          fontSize="$xs"
                          fontFamily="$mono"
                          color="$neutral11"
                          css={{ wordBreak: "break-all" }}
                        >
                          {path}
                        </Text>
                      )}
                    </For>
                  </VStack>
                </Box>
              </VStack>
            </Show>
          </VStack>
        </ModalBody>
        <ModalFooter display="flex" gap="$2">
          <Button onClick={props.onClose} colorScheme="neutral">
            {t("manage.media_picker.cancel")}
          </Button>
          <Button
            onClick={confirm}
            colorScheme="primary"
            disabled={validSelected().length === 0}
          >
            {t("manage.media_picker.confirm")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}

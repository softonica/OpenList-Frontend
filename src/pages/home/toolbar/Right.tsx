import {
  Box,
  createDisclosure,
  VStack,
  Text,
  Progress,
  ProgressIndicator,
  Badge,
  HStack,
} from "@hope-ui/solid"
import { createMemo, createSignal, Show, For, onCleanup } from "solid-js"
import { RightIcon } from "./Icon"
import { CgMoreO } from "solid-icons/cg"
import { TbCheckbox } from "solid-icons/tb"
import {
  objStore,
  selectAll,
  State,
  toggleCheckbox,
  userCan,
  me,
} from "~/store"
import { bus, r } from "~/utils"
import { operations } from "./operations"
import { IoMagnetOutline } from "solid-icons/io"
import { AiOutlineCloudUpload, AiOutlineSetting } from "solid-icons/ai"
import { RiSystemRefreshLine } from "solid-icons/ri"
import { usePath, useRouter, useT } from "~/hooks"
import { Motion } from "solid-motionone"
import { isTocVisible, setTocDisabled } from "~/components"
import { BiSolidBookContent } from "solid-icons/bi"
import { BsArrowLeftRight } from "solid-icons/bs"
import { UserMethods, Resp } from "~/types"
import { Link } from "@solidjs/router"
import { createSingleFlight } from "~/utils/single-flight"

export const Right = () => {
  const t = useT()
  const { isOpen, onToggle } = createDisclosure({
    defaultIsOpen: localStorage.getItem("more-open") === "true",
    onClose: () => localStorage.setItem("more-open", "false"),
    onOpen: () => localStorage.setItem("more-open", "true"),
  })
  const margin = createMemo(() => (isOpen() ? "$4" : "$5"))
  const isFolder = createMemo(() => objStore.state === State.Folder)
  const { refresh } = usePath()
  const { isShare } = useRouter()

  // Job process popup state
  const [showJobs, setShowJobs] = createSignal(false)
  const [runningJobs, setRunningJobs] = createSignal<any[]>([])
  let jobTimer: ReturnType<typeof setInterval> | undefined
  const taskTypes = ["copy", "move", "upload", "offline_download", "decompress"]
  const fetchJobs = createSingleFlight(async () => {
    try {
      const results: any[] = []
      for (const type of taskTypes) {
        try {
          const resp = (await r.get(`/task/${type}/undone`)) as Resp<any>
          if (resp.code === 200 && Array.isArray(resp.data)) {
            results.push(...resp.data.map((t: any) => ({ ...t, type })))
          }
        } catch {}
      }
      setRunningJobs(results)
    } catch {}
  })
  const toggleJobs = () => {
    setShowJobs(!showJobs())
    if (showJobs()) {
      fetchJobs()
      jobTimer = setInterval(fetchJobs, 3000)
    } else if (jobTimer) {
      clearInterval(jobTimer)
      jobTimer = undefined
    }
  }
  onCleanup(() => {
    if (jobTimer) clearInterval(jobTimer)
  })
  return (
    <Box
      class="left-toolbar-box"
      pos="fixed"
      right={margin()}
      bottom={margin()}
      zIndex="calc($modal - 1)"
    >
      <Show
        when={isOpen()}
        fallback={
          <RightIcon
            class="toolbar-toggle"
            as={CgMoreO}
            onClick={() => {
              onToggle()
            }}
          />
        }
      >
        <VStack
          class="left-toolbar"
          p="$1"
          rounded="$lg"
          spacing="$1"
          // shadow="0px 10px 30px -5px rgba(0, 0, 0, 0.3)"
          // bgColor={useColorModeValue("white", "$neutral4")()}
          bgColor="$neutral1"
          as={Motion.div}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          // @ts-ignore
          transition={{ duration: 0.2 }}
        >
          <VStack spacing="$1" class="left-toolbar-in">
            <Show
              when={
                isFolder() &&
                !isShare() &&
                (userCan("write_content") || objStore.write_content_bypass) &&
                objStore.write
              }
            >
              <RightIcon
                as={RiSystemRefreshLine}
                tips="refresh"
                onClick={() => {
                  refresh(undefined, true)
                }}
              />
              <RightIcon
                as={operations.new_file.icon}
                tips="new_file"
                onClick={() => {
                  bus.emit("tool", "new_file")
                }}
              />
              <RightIcon
                as={operations.mkdir.icon}
                p="$1_5"
                tips="mkdir"
                onClick={() => {
                  bus.emit("tool", "mkdir")
                }}
              />
            </Show>
            <Show
              when={
                isFolder() && !isShare() && userCan("move") && objStore.write
              }
            >
              <RightIcon
                as={operations.recursive_move.icon}
                tips="recursive_move"
                onClick={() => {
                  bus.emit("tool", "recursiveMove")
                }}
              />
            </Show>
            <Show
              when={
                isFolder() && !isShare() && userCan("delete") && objStore.write
              }
            >
              <RightIcon
                as={operations.remove_empty_directory.icon}
                tips="remove_empty_directory"
                onClick={() => {
                  bus.emit("tool", "removeEmptyDirectory")
                }}
              />
            </Show>
            <Show
              when={
                isFolder() && !isShare() && userCan("rename") && objStore.write
              }
            >
              <RightIcon
                as={operations.batch_rename.icon}
                tips="batch_rename"
                onClick={() => {
                  selectAll(true)
                  bus.emit("tool", "batchRename")
                }}
              />
            </Show>
            <Show
              when={
                isFolder() &&
                !isShare() &&
                (userCan("write_content") || objStore.write_content_bypass) &&
                objStore.write
              }
            >
              <RightIcon
                as={AiOutlineCloudUpload}
                tips="upload"
                onClick={() => {
                  bus.emit("tool", "upload")
                }}
              />
            </Show>
            <Show
              when={
                isFolder() &&
                !isShare() &&
                userCan("offline_download") &&
                objStore.write
              }
            >
              <RightIcon
                as={IoMagnetOutline}
                pl="0"
                tips="offline_download"
                onClick={() => {
                  bus.emit("tool", "offline_download")
                }}
              />
            </Show>
            <Show when={isTocVisible()}>
              <RightIcon
                as={BiSolidBookContent}
                tips="toggle_markdown_toc"
                onClick={() => {
                  setTocDisabled((disabled) => !disabled)
                }}
              />
            </Show>
            <RightIcon
              tips="toggle_checkbox"
              as={TbCheckbox}
              onClick={toggleCheckbox}
            />
            <RightIcon
              as={AiOutlineSetting}
              tips="local_settings"
              onClick={() => {
                bus.emit("tool", "local_settings")
              }}
            />
          </VStack>
          <Show when={!UserMethods.is_guest(me())}>
            <RightIcon tips="job" as={BsArrowLeftRight} onClick={toggleJobs} />
          </Show>
          <RightIcon tips="more" as={CgMoreO} onClick={onToggle} />
        </VStack>
      </Show>
      <Show when={showJobs()}>
        <VStack
          pos="fixed"
          right={`calc(${margin()} + 56px)`}
          bottom={margin()}
          zIndex="$modal"
          p="$4"
          rounded="$lg"
          spacing="$3"
          w="420px"
          maxH="60vh"
          overflowY="auto"
          bgColor="$neutral1"
          _dark={{ bgColor: "$neutral3" }}
          shadow="$lg"
          as={Motion.div}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
          transition={{ duration: 0.2 } as any}
        >
          <HStack w="$full" justifyContent="space-between">
            <Text fontSize="$sm" fontWeight="$semibold" color="$neutral11">
              {t("manage.sidemenu.tasks")}
            </Text>
            <Text fontSize="$xs" color="$neutral9">
              {runningJobs().length} running
            </Text>
          </HStack>
          <Show
            when={runningJobs().length > 0}
            fallback={
              <Text
                fontSize="$sm"
                color="$neutral9"
                py="$4"
                textAlign="center"
                w="$full"
              >
                Tidak ada job berjalan
              </Text>
            }
          >
            <For each={runningJobs().slice(0, 10)}>
              {(job) => (
                <VStack w="$full" spacing="$1" alignItems="start">
                  <HStack w="$full" justifyContent="space-between">
                    <Text
                      fontSize="$xs"
                      noOfLines={1}
                      flex="1"
                      color="$neutral11"
                    >
                      {job.name || job.id}
                    </Text>
                    <Badge
                      fontSize="$xs"
                      colorScheme={
                        job.state === 1
                          ? "success"
                          : job.state === 2
                            ? "info"
                            : job.state === 5 || job.state === 7
                              ? "danger"
                              : "neutral"
                      }
                    >
                      {t(`tasks.state.${job.state}`) || "..."}
                    </Badge>
                  </HStack>
                  <Show when={job.progress > 0}>
                    <Progress w="$full" size="xs" value={job.progress}>
                      <ProgressIndicator />
                    </Progress>
                  </Show>
                </VStack>
              )}
            </For>
            <Link
              href="/@manage/tasks"
              style={
                {
                  "font-size": "var(--hope-fontSizes-xs)",
                  "text-align": "center",
                  width: "100%",
                  color: "var(--hope-colors-info9)",
                  "text-decoration": "none",
                } as any
              }
            >
              {t("manage.sidemenu.tasks")} →
            </Link>
          </Show>
        </VStack>
      </Show>
    </Box>
  )
}

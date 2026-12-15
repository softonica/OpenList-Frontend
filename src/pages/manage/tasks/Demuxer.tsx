import {
  Badge,
  Box,
  Button,
  Checkbox,
  Heading,
  HStack,
  Text,
  VStack,
} from "@hope-ui/solid"
import {
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js"
import { FolderPicker, MediaFilePicker } from "~/components"
import { useManageTitle, useRouter, useT } from "~/hooks"
import type {
  MediaCapabilities,
  MediaDemuxProbeResponse,
  MediaStreamInfo,
  MediaSubmitResponse,
  MediaUnsupportedStream,
} from "~/types/media"
import { getFileSize, notify } from "~/utils"
import { formatClock } from "~/utils/mediaFormat"
import {
  getMediaCapabilities,
  probeDemux,
  submitDemux,
} from "~/utils/request_media"

interface MediaErrorData {
  error_code?: string
  details?: unknown
}

const getErrorData = (data: unknown): MediaErrorData | undefined => {
  if (data && typeof data === "object") {
    return data as MediaErrorData
  }
  return undefined
}

const detailsToString = (details: unknown): string => {
  if (typeof details === "string") return details
  try {
    const text = JSON.stringify(details)
    return text ? text.slice(0, 800) : ""
  } catch {
    return ""
  }
}

const formatRespError = (resp: {
  code: number
  message: string
  data: unknown
}): string => {
  const parts: string[] = []
  if (resp.message) parts.push(resp.message)
  const errorData = getErrorData(resp.data)
  if (errorData?.error_code) parts.push(errorData.error_code)
  if (errorData?.details !== undefined) {
    const detailText = detailsToString(errorData.details)
    if (detailText) parts.push(detailText)
  }
  return parts.join(" · ")
}

const baseDisplayName = (path: string): string => {
  const parts = path.split("/").filter(Boolean)
  return parts[parts.length - 1] || path
}

const stemOfPath = (path: string): string => {
  const name = baseDisplayName(path)
  const dot = name.lastIndexOf(".")
  return dot > 0 ? name.slice(0, dot) : name
}

const Demuxer = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.demuxer")
  const { to } = useRouter()

  const [capabilities, setCapabilities] =
    createSignal<MediaCapabilities | null>(null)
  const [capsLoadError, setCapsLoadError] = createSignal<string>()
  const capOk = () =>
    capabilities()?.enabled === true && capabilities()?.available === true

  const [sourcePath, setSourcePath] = createSignal<string | null>(null)
  const [pickerOpen, setPickerOpen] = createSignal(false)
  const [dstDir, setDstDir] = createSignal("")
  const [overwrite, setOverwrite] = createSignal(false)
  const [deleteSource, setDeleteSource] = createSignal(false)

  const [probe, setProbe] = createSignal<MediaDemuxProbeResponse | null>(null)
  const [probing, setProbing] = createSignal(false)
  const [probeError, setProbeError] = createSignal<string>()

  const [submitting, setSubmitting] = createSignal(false)
  const [submitError, setSubmitError] = createSignal<string>()
  const [submittedJob, setSubmittedJob] =
    createSignal<MediaSubmitResponse | null>(null)

  let probeSeq = 0
  let probeTimer: ReturnType<typeof setTimeout> | undefined

  onMount(async () => {
    try {
      const resp = await getMediaCapabilities()
      if (resp.code === 200 || resp.code === 202) {
        setCapabilities(resp.data)
      } else {
        setCapsLoadError(formatRespError(resp))
      }
    } catch (e) {
      setCapsLoadError(e instanceof Error ? e.message : String(e))
    }
  })

  onCleanup(() => {
    if (probeTimer !== undefined) clearTimeout(probeTimer)
    probeSeq++
  })

  const plan = createMemo(() => probe()?.demux_plan)
  const unsupported = createMemo<MediaUnsupportedStream[]>(
    () => plan()?.unsupported_streams ?? [],
  )
  const unsupportedByIndex = createMemo(() => {
    const map = new Map<number, MediaUnsupportedStream>()
    unsupported().forEach((item) => map.set(item.stream_index, item))
    return map
  })

  const loadProbe = async (srcPath: string, dst: string) => {
    const seq = ++probeSeq
    setProbing(true)
    setProbeError(undefined)
    try {
      const resp = await probeDemux(srcPath, dst.trim() || undefined)
      if (seq !== probeSeq) return
      if (resp.code === 200 || resp.code === 202) {
        setProbe(resp.data)
      } else {
        setProbe(null)
        setProbeError(formatRespError(resp))
      }
    } catch (e) {
      if (seq !== probeSeq) return
      setProbe(null)
      setProbeError(e instanceof Error ? e.message : String(e))
    } finally {
      if (seq === probeSeq) {
        setProbing(false)
      }
    }
  }

  const clearProbeTimer = () => {
    if (probeTimer !== undefined) {
      clearTimeout(probeTimer)
      probeTimer = undefined
    }
  }

  const onSourceSelected = (paths: string[]) => {
    const path = paths[0]
    if (!path) return
    // Invalidate any pending/in-flight probe for the previous source so a
    // late response cannot overwrite the new source's probe/plan.
    clearProbeTimer()
    probeSeq++
    setSourcePath(path)
    setSubmittedJob(null)
    setSubmitError(undefined)
    setProbe(null)
    void loadProbe(path, dstDir())
  }

  const onDstChange = (value: string) => {
    setDstDir(value)
    setSubmittedJob(null)
    setSubmitError(undefined)
    const src = sourcePath()
    if (!src) return
    // Invalidate an in-flight probe for the old destination immediately;
    // the debounced re-probe below issues a fresh sequence number.
    probeSeq++
    clearProbeTimer()
    setProbing(true)
    probeTimer = setTimeout(() => {
      void loadProbe(src, value)
    }, 400)
  }

  const canSubmit = () => {
    const currentPlan = plan()
    if (!sourcePath() || !dstDir().trim()) return false
    if (probing() || submitting()) return false
    if (!currentPlan) return false
    if ((currentPlan.outputs ?? []).length === 0) return false
    if (unsupported().length > 0) return false
    if (currentPlan.conflict && !overwrite()) return false
    if (!currentPlan.atomic_publish_supported) return false
    if (!capOk()) return false
    return true
  }

  const submit = async () => {
    const src = sourcePath()
    if (!src || !canSubmit()) return
    setSubmitting(true)
    setSubmitError(undefined)
    setSubmittedJob(null)
    try {
      const resp = await submitDemux({
        src_path: src,
        dst_dir: dstDir().trim(),
        overwrite: overwrite(),
        delete_source: deleteSource(),
      })
      if (resp.code === 200 || resp.code === 202) {
        setSubmittedJob(resp.data)
        notify.success(
          t("manage.demuxer.submit_success", { jobId: resp.data.job.id }),
        )
      } else {
        const message = formatRespError(resp)
        setSubmitError(message)
        notify.error(message)
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setSubmitError(message)
      notify.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  const targetDirText = () => {
    const src = sourcePath()
    const dst = dstDir().trim()
    if (!src || !dst) return ""
    const currentPlan = plan()
    if (currentPlan?.target_dir) return currentPlan.target_dir
    const dir = dst.length > 1 ? dst.replace(/\/+$/, "") : dst
    const prefix = dir.endsWith("/") ? dir : `${dir}/`
    return `${prefix}${stemOfPath(src)}/`
  }

  const videoDetails = (stream: MediaStreamInfo): string => {
    if (stream.kind !== "video") return ""
    const parts: string[] = []
    if (stream.width && stream.height) {
      parts.push(`${stream.width}×${stream.height}`)
    }
    if (stream.fps) parts.push(`${stream.fps} fps`)
    return parts.join(" · ")
  }

  const audioDetails = (stream: MediaStreamInfo): string => {
    if (stream.kind !== "audio") return ""
    const parts: string[] = []
    if (stream.channels) parts.push(`${stream.channels} ch`)
    if (stream.sample_rate) parts.push(`${stream.sample_rate} Hz`)
    if (stream.channel_layout) parts.push(stream.channel_layout)
    return parts.join(" · ")
  }

  const headerProps = {
    fontWeight: "bold",
    fontSize: "$sm",
    color: "$neutral11",
  }

  return (
    <VStack w="$full" alignItems="start" spacing="$4" maxW="1000px">
      <Heading size="lg">{t("manage.demuxer.title")}</Heading>
      <Text fontSize="$sm" color="$neutral11">
        {t("manage.demuxer.desc")}
      </Text>

      <Show when={capsLoadError()}>
        <Box
          w="$full"
          p="$3"
          rounded="$md"
          bgColor="$danger3"
          color="$danger11"
        >
          <Text fontSize="$sm" role="alert">
            {t("manage.demuxer.load_capabilities_failed", {
              message: capsLoadError() ?? "",
            })}
          </Text>
        </Box>
      </Show>

      <Show when={!capsLoadError() && !capabilities()}>
        <Box
          w="$full"
          p="$3"
          rounded="$md"
          bgColor="$neutral3"
          color="$neutral11"
        >
          <Text fontSize="$sm">{t("manage.demuxer.capabilities_loading")}</Text>
        </Box>
      </Show>

      <Show when={capabilities() && !capOk()}>
        <Box
          w="$full"
          p="$3"
          rounded="$md"
          bgColor="$warning3"
          color="$warning11"
        >
          <Show
            when={capabilities()?.enabled === false}
            fallback={
              <Text fontSize="$sm">
                {t("manage.demuxer.capabilities_unavailable", {
                  reason: capabilities()?.reason ?? "",
                })}
              </Text>
            }
          >
            <Text fontSize="$sm">
              {t("manage.demuxer.capabilities_disabled")}
              <Show when={capabilities()?.reason}>
                {` ${capabilities()?.reason}`}
              </Show>
            </Text>
          </Show>
        </Box>
      </Show>

      <Show when={capOk()}>
        <VStack
          w="$full"
          spacing="$4"
          p={{ "@initial": "$3", "@md": "$4" }}
          borderWidth="1px"
          borderColor="$neutral4"
          rounded="$lg"
        >
          {/* Source */}
          <VStack w="$full" alignItems="start" spacing="$2">
            <Text fontWeight="bold">{t("manage.demuxer.source_label")}</Text>
            <Button
              size="sm"
              colorScheme="accent"
              onClick={() => setPickerOpen(true)}
            >
              {t("manage.demuxer.choose_source")}
            </Button>
            <Show when={sourcePath()}>
              <Text
                fontSize="$sm"
                fontFamily="$mono"
                css={{ wordBreak: "break-all" }}
              >
                {sourcePath()}
              </Text>
            </Show>
            <Show when={probing()}>
              <Text fontSize="$sm" color="$neutral11" aria-live="polite">
                {t("manage.demuxer.probing")}
              </Text>
            </Show>
            <Show when={probeError()}>
              <Text fontSize="$sm" color="$danger11" role="alert">
                {t("manage.demuxer.probe_failed", {
                  message: probeError() ?? "",
                })}
              </Text>
            </Show>
          </VStack>

          {/* Probe streams table */}
          <Show when={probe()}>
            {(result) => (
              <VStack w="$full" alignItems="start" spacing="$2">
                <HStack spacing="$2" flexWrap="wrap" alignItems="center">
                  <Text fontSize="$sm" fontWeight="bold">
                    {result().name}
                  </Text>
                  <Text fontSize="$xs" color="$neutral11">
                    {getFileSize(result().size)}
                  </Text>
                  <Show when={result().format_name}>
                    <Badge colorScheme="neutral">{result().format_name}</Badge>
                  </Show>
                  <Show when={result().duration_sec !== undefined}>
                    <Text fontSize="$xs" color="$neutral11">
                      {formatClock(result().duration_sec)}
                    </Text>
                  </Show>
                </HStack>
                <Box
                  w="$full"
                  p="$1"
                  shadow="$md"
                  rounded="$lg"
                  overflowX="auto"
                >
                  <Show
                    when={(result().streams ?? []).length > 0}
                    fallback={
                      <Text color="$neutral11" p="$2">
                        {t("manage.demuxer.no_streams")}
                      </Text>
                    }
                  >
                    <HStack w="$full" minW="980px" spacing="$2" p="$2">
                      <Text w="3.5rem" {...headerProps}>
                        {t("manage.demuxer.col_index")}
                      </Text>
                      <Text w="6rem" {...headerProps}>
                        {t("manage.demuxer.col_kind")}
                      </Text>
                      <Text w="12rem" {...headerProps}>
                        {t("manage.demuxer.col_codec")}
                      </Text>
                      <Text w="6rem" {...headerProps}>
                        {t("manage.demuxer.col_language")}
                      </Text>
                      <Text w="10rem" {...headerProps}>
                        {t("manage.demuxer.col_title")}
                      </Text>
                      <Text w="6rem" {...headerProps}>
                        {t("manage.demuxer.col_duration")}
                      </Text>
                      <Text w="10rem" {...headerProps}>
                        {t("manage.demuxer.col_video")}
                      </Text>
                      <Text w="11rem" {...headerProps}>
                        {t("manage.demuxer.col_audio")}
                      </Text>
                      <Text w="8rem" {...headerProps}>
                        {t("manage.demuxer.col_flags")}
                      </Text>
                      <Text w="11rem" {...headerProps}>
                        {t("manage.demuxer.col_extractable")}
                      </Text>
                    </HStack>
                    <For each={result().streams ?? []}>
                      {(stream) => {
                        const unsupportedStream = () =>
                          unsupportedByIndex().get(stream.index)
                        return (
                          <HStack
                            w="$full"
                            minW="980px"
                            spacing="$2"
                            p="$2"
                            alignItems="center"
                            borderTopWidth="1px"
                            borderColor="$neutral4"
                          >
                            <Text w="3.5rem" fontSize="$sm">
                              {stream.index}
                            </Text>
                            <Text w="6rem" fontSize="$sm">
                              {stream.kind}
                            </Text>
                            <VStack w="12rem" alignItems="start" spacing="0">
                              <Text fontSize="$sm">{stream.codec}</Text>
                              <Show when={stream.codec_long}>
                                <Text fontSize="$xs" color="$neutral10">
                                  {stream.codec_long}
                                </Text>
                              </Show>
                            </VStack>
                            <Text w="6rem" fontSize="$sm">
                              {stream.language || "—"}
                            </Text>
                            <Text
                              w="10rem"
                              fontSize="$sm"
                              css={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                              title={stream.title}
                            >
                              {stream.title || "—"}
                            </Text>
                            <Text w="6rem" fontSize="$sm">
                              {formatClock(stream.duration_sec)}
                            </Text>
                            <Text w="10rem" fontSize="$sm">
                              {videoDetails(stream) || "—"}
                            </Text>
                            <Text w="11rem" fontSize="$sm">
                              {audioDetails(stream) || "—"}
                            </Text>
                            <HStack w="8rem" spacing="$1" flexWrap="wrap">
                              <Show
                                when={stream.default}
                                fallback={
                                  <Show when={stream.forced}>
                                    <Badge colorScheme="info">
                                      {t("manage.demuxer.flag_forced")}
                                    </Badge>
                                  </Show>
                                }
                              >
                                <Badge colorScheme="success">
                                  {t("manage.demuxer.flag_default")}
                                </Badge>
                              </Show>
                              <Show when={stream.default && stream.forced}>
                                <Badge colorScheme="info">
                                  {t("manage.demuxer.flag_forced")}
                                </Badge>
                              </Show>
                              <Show when={!stream.default && !stream.forced}>
                                <Text fontSize="$sm" color="$neutral10">
                                  —
                                </Text>
                              </Show>
                            </HStack>
                            <Box w="11rem">
                              <Show
                                when={unsupportedStream()}
                                fallback={
                                  <Show
                                    when={stream.extractable}
                                    fallback={
                                      <VStack alignItems="start" spacing="0">
                                        <Badge colorScheme="danger">
                                          {t("manage.demuxer.unsupported")}
                                        </Badge>
                                        <Show
                                          when={stream.not_extractable_reason}
                                        >
                                          <Text
                                            fontSize="$xs"
                                            color="$danger11"
                                          >
                                            {stream.not_extractable_reason}
                                          </Text>
                                        </Show>
                                      </VStack>
                                    }
                                  >
                                    <Badge colorScheme="success">
                                      {t("manage.demuxer.extractable")}
                                    </Badge>
                                  </Show>
                                }
                              >
                                {(item) => (
                                  <VStack alignItems="start" spacing="0">
                                    <Badge colorScheme="danger">
                                      {t("manage.demuxer.unsupported")}
                                    </Badge>
                                    <Text
                                      fontSize="$xs"
                                      color="$danger11"
                                      css={{ wordBreak: "break-all" }}
                                    >
                                      {[item().error_code, item().message]
                                        .filter(Boolean)
                                        .join(": ")}
                                    </Text>
                                  </VStack>
                                )}
                              </Show>
                            </Box>
                          </HStack>
                        )
                      }}
                    </For>
                  </Show>
                </Box>
              </VStack>
            )}
          </Show>

          {/* Destination */}
          <VStack w="$full" alignItems="start" spacing="$2">
            <Text fontWeight="bold">{t("manage.demuxer.destination")}</Text>
            <FolderPicker
              id="demuxer-destination"
              value={dstDir()}
              onChange={onDstChange}
              placeholder={t("global.choose_or_input_path")}
            />
            <Show when={!dstDir().trim()}>
              <Text fontSize="$xs" color="$warning11">
                {t("manage.demuxer.destination_required")}
              </Text>
            </Show>
            <Show when={targetDirText()}>
              <Text
                fontSize="$sm"
                fontFamily="$mono"
                css={{ wordBreak: "break-all" }}
              >
                {t("manage.demuxer.target_dir", { path: targetDirText() })}
              </Text>
            </Show>
          </VStack>

          {/* Plan warnings */}
          <Show when={plan()?.conflict}>
            <Box
              w="$full"
              p="$3"
              rounded="$md"
              bgColor="$warning3"
              color="$warning11"
            >
              <Text fontSize="$sm" role="alert">
                {t("manage.demuxer.conflict_warning")}
              </Text>
            </Box>
          </Show>
          <Show
            when={
              dstDir().trim() !== "" &&
              plan() &&
              !plan()?.atomic_publish_supported
            }
          >
            <Box
              w="$full"
              p="$3"
              rounded="$md"
              bgColor="$warning3"
              color="$warning11"
            >
              <Text fontSize="$sm" role="alert">
                {t("manage.demuxer.atomic_warning")}
              </Text>
            </Box>
          </Show>

          {/* Planned outputs */}
          <Show when={plan()}>
            {(currentPlan) => (
              <VStack w="$full" alignItems="start" spacing="$2">
                <Heading size="lg">{t("manage.demuxer.outputs_title")}</Heading>
                <Show
                  when={(currentPlan().outputs ?? []).length > 0}
                  fallback={
                    <Text color="$neutral11">
                      {t("manage.demuxer.no_outputs")}
                    </Text>
                  }
                >
                  <VStack w="$full" alignItems="stretch" spacing="$1">
                    <For each={currentPlan().outputs}>
                      {(output) => (
                        <HStack
                          spacing="$2"
                          alignItems="center"
                          flexWrap="wrap"
                        >
                          <Badge colorScheme="neutral">{output.kind}</Badge>
                          <Text
                            fontSize="$sm"
                            fontFamily="$mono"
                            css={{ wordBreak: "break-all" }}
                          >
                            {output.name}
                          </Text>
                          <Text
                            fontSize="$xs"
                            color="$neutral11"
                            fontFamily="$mono"
                            css={{ wordBreak: "break-all" }}
                          >
                            {output.path}
                          </Text>
                          <Show when={output.language}>
                            <Text fontSize="$xs" color="$neutral11">
                              {output.language}
                            </Text>
                          </Show>
                        </HStack>
                      )}
                    </For>
                  </VStack>
                </Show>
              </VStack>
            )}
          </Show>

          <HStack spacing="$4" flexWrap="wrap">
            <Checkbox
              checked={overwrite()}
              onChange={(e) => setOverwrite(e.currentTarget.checked)}
            >
              {t("manage.demuxer.overwrite")}
            </Checkbox>
            <Checkbox
              checked={deleteSource()}
              onChange={(e) => setDeleteSource(e.currentTarget.checked)}
            >
              {t("manage.demuxer.delete_source")}
            </Checkbox>
          </HStack>

          <Show when={submitError()}>
            <Text fontSize="$sm" color="$danger11" role="alert">
              {submitError()}
            </Text>
          </Show>

          <Button
            colorScheme="accent"
            loading={submitting()}
            disabled={!canSubmit()}
            onClick={() => void submit()}
          >
            {submitting()
              ? t("manage.demuxer.submitting")
              : t("manage.demuxer.submit")}
          </Button>

          <Show when={submittedJob()}>
            {(submitted) => (
              <VStack w="$full" alignItems="start" spacing="$2">
                <HStack spacing="$2" flexWrap="wrap" alignItems="center">
                  <Text fontSize="$sm" fontWeight="bold">
                    {t("manage.demuxer.submitted_job", {
                      jobId: submitted().job.id,
                    })}
                  </Text>
                  <Show when={submitted().deduplicated}>
                    <Badge colorScheme="info">
                      {t("manage.demuxer.submitted_deduplicated")}
                    </Badge>
                  </Show>
                </HStack>
                <Button
                  size="sm"
                  colorScheme="accent"
                  onClick={() => to("/@manage/tasks/demuxer-tasks")}
                >
                  {t("manage.demuxer.view_demuxer_tasks")}
                </Button>
              </VStack>
            )}
          </Show>
        </VStack>
      </Show>

      <MediaFilePicker
        opened={pickerOpen()}
        onClose={() => setPickerOpen(false)}
        onSelect={onSourceSelected}
        role="demux"
      />
    </VStack>
  )
}

export default Demuxer

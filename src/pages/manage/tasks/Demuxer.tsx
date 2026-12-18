import { Box, Button, Checkbox, HStack, Text, VStack } from "@hope-ui/solid"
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
import {
  TaskCard,
  TaskPage,
  TaskPill,
  TaskSectionTitle,
  useTaskPalette,
} from "./taskUi"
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
  const p = useTaskPalette()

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
    <TaskPage>
      <Show when={capsLoadError()}>
        <HStack
          w="$full"
          spacing="8px"
          alignItems="flex-start"
          px="12px"
          py="8px"
          rounded="8px"
          borderWidth="1px"
          borderColor={p().roseBorder}
          bgColor={p().roseBg}
          color={p().roseText}
        >
          <Text fontSize="11px" color="inherit" role="alert">
            {t("manage.demuxer.load_capabilities_failed", {
              message: capsLoadError() ?? "",
            })}
          </Text>
        </HStack>
      </Show>

      <Show when={!capsLoadError() && !capabilities()}>
        <Text fontSize="12px" color={p().muted}>
          {t("manage.demuxer.capabilities_loading")}
        </Text>
      </Show>

      <Show when={capabilities() && !capOk()}>
        <HStack
          w="$full"
          spacing="8px"
          alignItems="flex-start"
          px="12px"
          py="8px"
          rounded="8px"
          borderWidth="1px"
          borderColor={p().amberBorder}
          bgColor={p().amberBg}
          color={p().amberText}
          role="alert"
        >
          <Show
            when={capabilities()?.enabled === false}
            fallback={
              <Text fontSize="11px" color="inherit">
                {t("manage.demuxer.capabilities_unavailable", {
                  reason: capabilities()?.reason ?? "",
                })}
              </Text>
            }
          >
            <Text fontSize="11px" color="inherit">
              {t("manage.demuxer.capabilities_disabled")}
              <Show when={capabilities()?.reason}>
                {` ${capabilities()?.reason}`}
              </Show>
            </Text>
          </Show>
        </HStack>
      </Show>

      <Show when={capOk()}>
        <Box
          w="$full"
          display="grid"
          gridTemplateColumns={{
            "@initial": "minmax(0, 1fr)",
            "@xl": "minmax(0, 2fr) minmax(0, 1fr)",
          }}
          gap="14px"
          alignItems="start"
        >
          <TaskCard>
            <TaskSectionTitle label={t("manage.demuxer.source_label")} />
            <Button
              size="sm"
              colorScheme="accent"
              w={{ "@initial": "$full", "@sm": "auto" }}
              alignSelf={{ "@initial": "stretch", "@sm": "flex-start" }}
              onClick={() => setPickerOpen(true)}
            >
              {t("manage.demuxer.choose_source")}
            </Button>
            <Show when={sourcePath()}>
              <HStack
                w="$full"
                spacing="8px"
                alignItems="flex-start"
                px="10px"
                py="8px"
                rounded="8px"
                borderWidth="1px"
                borderColor={p().cardBorder}
                bgColor={p().input}
                color={p().textSoft}
              >
                <Text
                  fontSize="11px"
                  fontFamily="$mono"
                  color="inherit"
                  css={{ wordBreak: "break-all" }}
                >
                  {sourcePath()}
                </Text>
              </HStack>
            </Show>
            <Show when={probing()}>
              <Text fontSize="11px" color={p().muted} aria-live="polite">
                {t("manage.demuxer.probing")}
              </Text>
            </Show>
            <Show when={probeError()}>
              <HStack
                spacing="8px"
                alignItems="flex-start"
                px="10px"
                py="6px"
                rounded="6px"
                borderWidth="1px"
                borderColor={p().roseBorderSoft}
                bgColor={p().roseDeep}
                color={p().roseText}
                role="alert"
              >
                <Text fontSize="11px" color="inherit">
                  {t("manage.demuxer.probe_failed", {
                    message: probeError() ?? "",
                  })}
                </Text>
              </HStack>
            </Show>

            <Show when={probe()}>
              {(result) => (
                <VStack w="$full" alignItems="stretch" spacing="10px">
                  <HStack
                    w="$full"
                    spacing="6px"
                    flexWrap="wrap"
                    alignItems="center"
                    pt="4px"
                    borderTopWidth="1px"
                    borderColor={p().borderSoft}
                  >
                    <Text
                      fontSize="12px"
                      fontWeight="600"
                      color={p().text}
                      css={{ wordBreak: "break-all" }}
                    >
                      {result().name}
                    </Text>
                    <Text fontSize="11px" fontFamily="$mono" color={p().muted}>
                      {getFileSize(result().size)}
                    </Text>
                    <Show when={result().format_name}>
                      <TaskPill
                        label={result().format_name ?? ""}
                        tone="neutral"
                        palette={p()}
                      />
                    </Show>
                    <Show when={result().duration_sec !== undefined}>
                      <Text
                        fontSize="11px"
                        fontFamily="$mono"
                        color={p().muted}
                      >
                        {formatClock(result().duration_sec)}
                      </Text>
                    </Show>
                  </HStack>

                  <Show
                    when={(result().streams ?? []).length > 0}
                    fallback={
                      <Text fontSize="12px" color={p().muted}>
                        {t("manage.demuxer.no_streams")}
                      </Text>
                    }
                  >
                    <VStack w="$full" spacing="8px" alignItems="stretch">
                      <For each={result().streams ?? []}>
                        {(stream) => {
                          const unsupportedStream = () =>
                            unsupportedByIndex().get(stream.index)
                          return (
                            <VStack
                              w="$full"
                              minW="0"
                              alignItems="stretch"
                              spacing="0"
                              p="10px"
                              rounded="8px"
                              borderWidth="1px"
                              borderColor={p().cardBorder}
                              bgColor={p().panel}
                            >
                              <HStack
                                w="$full"
                                alignItems="center"
                                justifyContent="space-between"
                                gap="8px"
                                flexWrap="wrap"
                              >
                                <HStack
                                  spacing="6px"
                                  alignItems="center"
                                  flexWrap="wrap"
                                  minW="0"
                                >
                                  <TaskPill
                                    label={`#${stream.index}`}
                                    tone="neutral"
                                    palette={p()}
                                  />
                                  <TaskPill
                                    label={stream.kind}
                                    tone={
                                      stream.kind === "video"
                                        ? "indigo"
                                        : stream.kind === "audio"
                                          ? "sky"
                                          : "amber"
                                    }
                                    palette={p()}
                                  />
                                  <Text
                                    fontSize="12px"
                                    fontWeight="500"
                                    color={p().text}
                                    css={{ wordBreak: "break-all" }}
                                  >
                                    {stream.codec}
                                    <Show when={stream.codec_long}>
                                      <Text
                                        as="span"
                                        fontSize="11px"
                                        fontWeight="400"
                                        color={p().muted}
                                      >
                                        {` · ${stream.codec_long}`}
                                      </Text>
                                    </Show>
                                  </Text>
                                </HStack>
                                <HStack
                                  spacing="4px"
                                  alignItems="center"
                                  flexWrap="wrap"
                                  flexShrink={0}
                                >
                                  <Show when={stream.default}>
                                    <TaskPill
                                      label={t("manage.demuxer.flag_default")}
                                      tone="emerald"
                                      palette={p()}
                                    />
                                  </Show>
                                  <Show when={stream.forced}>
                                    <TaskPill
                                      label={t("manage.demuxer.flag_forced")}
                                      tone="sky"
                                      palette={p()}
                                    />
                                  </Show>
                                  <Show when={unsupportedStream()}>
                                    <TaskPill
                                      label={t("manage.demuxer.unsupported")}
                                      tone="rose"
                                      palette={p()}
                                    />
                                  </Show>
                                  <Show
                                    when={
                                      !unsupportedStream() && stream.extractable
                                    }
                                  >
                                    <TaskPill
                                      label={t("manage.demuxer.extractable")}
                                      tone="emerald"
                                      palette={p()}
                                    />
                                  </Show>
                                  <Show
                                    when={
                                      !unsupportedStream() &&
                                      !stream.extractable
                                    }
                                  >
                                    <TaskPill
                                      label={t("manage.demuxer.unsupported")}
                                      tone="rose"
                                      palette={p()}
                                    />
                                  </Show>
                                </HStack>
                              </HStack>

                              <Box
                                w="$full"
                                mt="8px"
                                display="grid"
                                gridTemplateColumns={{
                                  "@initial": "repeat(2, minmax(0, 1fr))",
                                  "@sm": "repeat(auto-fit, minmax(130px, 1fr))",
                                }}
                                gap="8px"
                              >
                                <VStack
                                  alignItems="flex-start"
                                  spacing="0"
                                  minW="0"
                                >
                                  <Text
                                    fontSize="10px"
                                    fontWeight="500"
                                    color={p().subtle}
                                    letterSpacing="0.04em"
                                    textTransform="uppercase"
                                  >
                                    {t("manage.demuxer.col_language")}
                                  </Text>
                                  <Text fontSize="11px" color={p().textSoft}>
                                    {stream.language || "—"}
                                  </Text>
                                </VStack>
                                <VStack
                                  alignItems="flex-start"
                                  spacing="0"
                                  minW="0"
                                >
                                  <Text
                                    fontSize="10px"
                                    fontWeight="500"
                                    color={p().subtle}
                                    letterSpacing="0.04em"
                                    textTransform="uppercase"
                                  >
                                    {t("manage.demuxer.col_title")}
                                  </Text>
                                  <Text
                                    fontSize="11px"
                                    color={p().textSoft}
                                    title={stream.title}
                                    css={{ wordBreak: "break-word" }}
                                  >
                                    {stream.title || "—"}
                                  </Text>
                                </VStack>
                                <VStack
                                  alignItems="flex-start"
                                  spacing="0"
                                  minW="0"
                                >
                                  <Text
                                    fontSize="10px"
                                    fontWeight="500"
                                    color={p().subtle}
                                    letterSpacing="0.04em"
                                    textTransform="uppercase"
                                  >
                                    {t("manage.demuxer.col_duration")}
                                  </Text>
                                  <Text
                                    fontSize="11px"
                                    fontFamily="$mono"
                                    color={p().textSoft}
                                  >
                                    {formatClock(stream.duration_sec)}
                                  </Text>
                                </VStack>
                                <Show when={videoDetails(stream)}>
                                  <VStack
                                    alignItems="flex-start"
                                    spacing="0"
                                    minW="0"
                                  >
                                    <Text
                                      fontSize="10px"
                                      fontWeight="500"
                                      color={p().subtle}
                                      letterSpacing="0.04em"
                                      textTransform="uppercase"
                                    >
                                      {t("manage.demuxer.col_video")}
                                    </Text>
                                    <Text fontSize="11px" color={p().textSoft}>
                                      {videoDetails(stream)}
                                    </Text>
                                  </VStack>
                                </Show>
                                <Show when={audioDetails(stream)}>
                                  <VStack
                                    alignItems="flex-start"
                                    spacing="0"
                                    minW="0"
                                  >
                                    <Text
                                      fontSize="10px"
                                      fontWeight="500"
                                      color={p().subtle}
                                      letterSpacing="0.04em"
                                      textTransform="uppercase"
                                    >
                                      {t("manage.demuxer.col_audio")}
                                    </Text>
                                    <Text fontSize="11px" color={p().textSoft}>
                                      {audioDetails(stream)}
                                    </Text>
                                  </VStack>
                                </Show>
                              </Box>

                              <Show
                                when={
                                  unsupportedStream() ||
                                  (!stream.extractable &&
                                    stream.not_extractable_reason)
                                }
                              >
                                <Text
                                  mt="8px"
                                  fontSize="11px"
                                  color={p().roseText}
                                  css={{ wordBreak: "break-all" }}
                                >
                                  {unsupportedStream()
                                    ? [
                                        unsupportedStream()?.error_code,
                                        unsupportedStream()?.message,
                                      ]
                                        .filter(Boolean)
                                        .join(": ")
                                    : stream.not_extractable_reason}
                                </Text>
                              </Show>
                            </VStack>
                          )
                        }}
                      </For>
                    </VStack>
                  </Show>
                </VStack>
              )}
            </Show>
          </TaskCard>

          <Box
            w="$full"
            minW="0"
            position={{ "@initial": "static", "@xl": "sticky" }}
            top="16px"
          >
            <TaskCard>
              <TaskSectionTitle label={t("manage.demuxer.destination")} />
              <FolderPicker
                id="demuxer-destination"
                value={dstDir()}
                onChange={onDstChange}
                placeholder={t("global.choose_or_input_path")}
              />
              <Show when={!dstDir().trim()}>
                <Text fontSize="11px" color={p().amberText}>
                  {t("manage.demuxer.destination_required")}
                </Text>
              </Show>
              <Show when={targetDirText()}>
                <Text
                  fontSize="11px"
                  fontFamily="$mono"
                  color={p().muted}
                  css={{ wordBreak: "break-all" }}
                >
                  {t("manage.demuxer.target_dir", {
                    path: targetDirText(),
                  })}
                </Text>
              </Show>

              <Show when={plan()?.conflict}>
                <HStack
                  spacing="8px"
                  alignItems="flex-start"
                  px="10px"
                  py="6px"
                  rounded="6px"
                  borderWidth="1px"
                  borderColor={p().amberBorder}
                  bgColor={p().amberBg}
                  color={p().amberText}
                  role="alert"
                >
                  <Text fontSize="11px" color="inherit">
                    {t("manage.demuxer.conflict_warning")}
                  </Text>
                </HStack>
              </Show>
              <Show
                when={
                  dstDir().trim() !== "" &&
                  plan() &&
                  !plan()?.atomic_publish_supported
                }
              >
                <HStack
                  spacing="8px"
                  alignItems="flex-start"
                  px="10px"
                  py="6px"
                  rounded="6px"
                  borderWidth="1px"
                  borderColor={p().amberBorder}
                  bgColor={p().amberBg}
                  color={p().amberText}
                  role="alert"
                >
                  <Text fontSize="11px" color="inherit">
                    {t("manage.demuxer.atomic_warning")}
                  </Text>
                </HStack>
              </Show>

              <Show when={plan()}>
                {(currentPlan) => (
                  <VStack
                    w="$full"
                    alignItems="stretch"
                    spacing="6px"
                    pt="10px"
                    borderTopWidth="1px"
                    borderColor={p().borderSoft}
                  >
                    <Text
                      fontSize="11px"
                      fontWeight="600"
                      letterSpacing="0.05em"
                      textTransform="uppercase"
                      color={p().textSoft}
                    >
                      {t("manage.demuxer.outputs_title")}
                    </Text>
                    <Show
                      when={(currentPlan().outputs ?? []).length > 0}
                      fallback={
                        <Text fontSize="11px" color={p().muted}>
                          {t("manage.demuxer.no_outputs")}
                        </Text>
                      }
                    >
                      <VStack w="$full" alignItems="stretch" spacing="6px">
                        <For each={currentPlan().outputs}>
                          {(output) => (
                            <VStack
                              w="$full"
                              alignItems="stretch"
                              spacing="2px"
                              p="8px"
                              rounded="6px"
                              borderWidth="1px"
                              borderColor={p().cardBorder}
                              bgColor={p().input}
                            >
                              <HStack
                                spacing="6px"
                                alignItems="center"
                                flexWrap="wrap"
                              >
                                <TaskPill
                                  label={output.kind}
                                  tone="neutral"
                                  palette={p()}
                                />
                                <Text
                                  fontSize="11px"
                                  fontFamily="$mono"
                                  color={p().text}
                                  css={{ wordBreak: "break-all" }}
                                >
                                  {output.name}
                                </Text>
                                <Show when={output.language}>
                                  <Text fontSize="10px" color={p().muted}>
                                    {output.language}
                                  </Text>
                                </Show>
                              </HStack>
                              <Text
                                fontSize="10px"
                                fontFamily="$mono"
                                color={p().subtle}
                                css={{ wordBreak: "break-all" }}
                              >
                                {output.path}
                              </Text>
                            </VStack>
                          )}
                        </For>
                      </VStack>
                    </Show>
                  </VStack>
                )}
              </Show>

              <HStack spacing="14px" flexWrap="wrap" pt="4px">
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
                <Text fontSize="11px" color={p().roseText} role="alert">
                  {submitError()}
                </Text>
              </Show>

              <Button
                size="sm"
                w="$full"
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
                  <VStack w="$full" alignItems="stretch" spacing="8px">
                    <HStack spacing="6px" flexWrap="wrap" alignItems="center">
                      <Text fontSize="12px" fontWeight="500" color={p().text}>
                        {t("manage.demuxer.submitted_job", {
                          jobId: submitted().job.id,
                        })}
                      </Text>
                      <Show when={submitted().deduplicated}>
                        <TaskPill
                          label={t("manage.demuxer.submitted_deduplicated")}
                          tone="sky"
                          palette={p()}
                        />
                      </Show>
                    </HStack>
                    <Button
                      size="sm"
                      colorScheme="accent"
                      variant="outline"
                      onClick={() => to("/@manage/tasks/demuxer-tasks")}
                    >
                      {t("manage.demuxer.view_demuxer_tasks")}
                    </Button>
                  </VStack>
                )}
              </Show>
            </TaskCard>
          </Box>
        </Box>
      </Show>

      <MediaFilePicker
        opened={pickerOpen()}
        onClose={() => setPickerOpen(false)}
        onSelect={onSourceSelected}
        role="demux"
      />
    </TaskPage>
  )
}

export default Demuxer

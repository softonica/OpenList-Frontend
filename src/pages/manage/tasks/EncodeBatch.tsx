import {
  Badge,
  Box,
  Button,
  Checkbox,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Input,
  Text,
  VStack,
} from "@hope-ui/solid"
import { createSignal, For, onCleanup, Show } from "solid-js"
import { FolderPicker, SelectWrapper } from "~/components"
import { useManageTitle, useRouter, useT } from "~/hooks"
import { Resp } from "~/types"
import type { EncodeCapabilities } from "~/types/encode"
import type {
  EncodeWatcherItem,
  EncodeWatcherStatus,
  EncodeWatcherUpsert,
} from "~/types/encodeWatcher"
import {
  clearEncodeWatcherItems,
  deleteEncodeWatcherItem,
  getEncodeWatcher,
  listEncodeWatcherItems,
  putEncodeWatcher,
  retryEncodeWatcherItem,
  scanEncodeWatcher,
} from "~/utils/request_encode_watcher"
import {
  ext,
  fsList,
  getFileSize,
  notify,
  pathJoin,
  r,
  standardizePath,
} from "~/utils"
import { password } from "~/store"

interface ScannedFile {
  path: string
  name: string
  size: number
}

interface FileResult {
  ok: boolean
  message: string
}

interface EncodeProfile {
  video_codec: string
  video_encoder: "auto" | "nvenc" | "cpu"
  gpu_cq: number
  crf: number
  preset: string
  audio_mode: string
  subtitle_mode: string
  hdr_policy: string
  delete_source: boolean
  overwrite: boolean
}

interface PendingFile {
  path: string
  dstDir: string
  profile: EncodeProfile
}

const DEFAULT_EXTENSIONS = "mkv,mp4,avi,webm"
const MAX_SCAN_DEPTH = 3
const MAX_SCAN_FILES = 500

const statusColor = (
  status: string,
): "neutral" | "info" | "warning" | "success" | "danger" => {
  switch (status) {
    case "pending":
      return "neutral"
    case "downloading":
    case "uploading":
      return "info"
    case "encoding":
    case "validating":
      return "warning"
    case "ready":
    case "queued":
      return "info"
    case "completed":
    case "done":
      return "success"
    case "failed":
    case "cancelled":
    case "canceled":
      return "danger"
    default:
      return "neutral"
  }
}

const EncodeBatch = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.encode_batch")
  const { to } = useRouter()

  const [inputDir, setInputDir] = createSignal("/")
  const [outputDir, setOutputDir] = createSignal("/")
  const [recursive, setRecursive] = createSignal(false)
  const [extensions, setExtensions] = createSignal(DEFAULT_EXTENSIONS)
  const [files, setFiles] = createSignal<ScannedFile[]>([])
  const [scanned, setScanned] = createSignal(false)
  const [scanning, setScanning] = createSignal(false)
  const [starting, setStarting] = createSignal(false)
  const [pending, setPending] = createSignal<PendingFile[]>([])
  const [results, setResults] = createSignal<Record<string, FileResult>>({})

  const [codec, setCodec] = createSignal("hevc")
  const [videoEncoder, setVideoEncoder] = createSignal<
    "auto" | "nvenc" | "cpu"
  >("auto")
  const [gpuCq, setGpuCq] = createSignal(30)
  const [capabilities, setCapabilities] =
    createSignal<EncodeCapabilities | null>(null)
  const [crf, setCrf] = createSignal(24)
  const [preset, setPreset] = createSignal("medium")
  const [audioMode, setAudioMode] = createSignal("single")
  const [subtitleMode, setSubtitleMode] = createSignal("hard")
  const [deleteSource, setDeleteSource] = createSignal(true)

  const [watcherStatus, setWatcherStatus] =
    createSignal<EncodeWatcherStatus | null>(null)
  const [watcherItems, setWatcherItems] = createSignal<EncodeWatcherItem[]>([])
  const [autoEnabled, setAutoEnabled] = createSignal(false)
  const [watcherSaving, setWatcherSaving] = createSignal(false)
  const [watcherScanning, setWatcherScanning] = createSignal(false)
  const [retryingItemId, setRetryingItemId] = createSignal(0)
  const [deletingItemId, setDeletingItemId] = createSignal(0)
  const [clearingItems, setClearingItems] = createSignal(false)
  // After the server reports its per-user job quota (HTTP 429), wait before
  // retrying so a large batch drains automatically instead of flooding it.
  let retryAt = 0

  const sameDir = () =>
    standardizePath(inputDir()) === standardizePath(outputDir())

  const changeInput = (value: string) => {
    const prev = inputDir()
    setInputDir(value)
    if (standardizePath(outputDir()) === standardizePath(prev)) {
      setOutputDir(value)
    }
  }

  const parseExtensions = () =>
    new Set(
      extensions()
        .split(",")
        .map((item) => item.trim().toLowerCase().replace(/^\./, ""))
        .filter(Boolean),
    )

  const scan = async () => {
    const root = standardizePath(inputDir())
    const allowed = parseExtensions()
    const found: ScannedFile[] = []
    let capped = false

    const walk = async (dir: string, depth: number): Promise<void> => {
      if (found.length >= MAX_SCAN_FILES) {
        capped = true
        return
      }
      const resp = await fsList(dir, password(), 1, 0, false)
      if (resp.code !== 200) {
        throw new Error(resp.message)
      }
      for (const item of resp.data?.content ?? []) {
        if (found.length >= MAX_SCAN_FILES) {
          capped = true
          return
        }
        if (item.name.startsWith(".")) continue
        if (item.is_dir) {
          if (recursive() && depth < MAX_SCAN_DEPTH) {
            await walk(pathJoin(dir, item.name), depth + 1)
          }
          continue
        }
        if (!allowed.has(ext(item.name).toLowerCase())) continue
        found.push({
          path: pathJoin(dir, item.name),
          name: item.name,
          size: item.size,
        })
      }
    }

    setScanning(true)
    setScanned(false)
    setFiles([])
    setPending([])
    setResults({})
    try {
      await walk(root, 0)
      setFiles(found)
      if (capped) {
        notify.info(
          t("manage.encode_batch.limit_reached", { count: MAX_SCAN_FILES }),
        )
      } else if (found.length === 0) {
        notify.info(t("manage.encode_batch.no_files"))
      }
    } catch (e) {
      setFiles(found)
      notify.error(e instanceof Error ? e.message : String(e))
    } finally {
      setScanned(true)
      setScanning(false)
    }
  }

  const buildProfile = (): EncodeProfile => ({
    video_codec: codec(),
    video_encoder: videoEncoder(),
    gpu_cq: gpuCq(),
    crf: crf(),
    preset: preset(),
    audio_mode: audioMode(),
    subtitle_mode: subtitleMode(),
    hdr_policy: "reject",
    delete_source: deleteSource(),
    overwrite: false,
  })

  // flushPending submits every queued file. When the server rejects a file
  // because the per-user active-job quota is full (HTTP 429) it stops and
  // keeps the remaining files queued; the job poller retries later.
  const flushPending = async (notifyResult = true) => {
    const queue = pending()
    if (starting() || queue.length === 0 || Date.now() < retryAt) return

    setStarting(true)
    const remaining: PendingFile[] = []
    let success = 0
    let failed = 0
    let blocked = false
    for (const item of queue) {
      if (blocked) {
        remaining.push(item)
        continue
      }
      const resp = (await r.post("/fs/encode", {
        path: item.path,
        dst_dir: item.dstDir,
        profile: item.profile,
      })) as unknown as Resp<unknown>
      const ok = resp.code === 200 || resp.code === 202
      if (ok) {
        success++
      } else if (resp.code === 429) {
        blocked = true
        retryAt = Date.now() + 15000
        remaining.push(item)
        continue
      } else {
        failed++
      }
      setResults((prev) => ({
        ...prev,
        [item.path]: { ok, message: resp.message },
      }))
    }
    setPending(remaining)
    setStarting(false)
    if (notifyResult && success > 0) {
      notify.success(t("manage.encode_batch.start_success", { count: success }))
    }
    if (notifyResult && failed > 0) {
      notify.error(t("manage.encode_batch.start_failed", { count: failed }))
    }
  }

  const startAll = async () => {
    if (files().length === 0) {
      notify.warning(t("manage.encode_batch.no_files"))
      return
    }
    if (sameDir() && !deleteSource()) {
      notify.warning(t("manage.encode_batch.delete_source_required"))
      return
    }
    retryAt = 0
    const dstDir = standardizePath(outputDir())
    const profile = buildProfile()
    setPending(files().map((file) => ({ path: file.path, dstDir, profile })))
    await flushPending()
  }

  const loadCapabilities = async () => {
    const resp = (await r.get(
      "/fs/encode/capabilities",
    )) as unknown as Resp<EncodeCapabilities>
    if (resp.code === 200 && resp.data) {
      setCapabilities(resp.data)
      if (typeof resp.data.gpu_cq === "number" && resp.data.gpu_cq > 0) {
        setGpuCq(resp.data.gpu_cq)
      }
    }
  }

  const codecOptions = () => {
    const base = [
      { value: "hevc", label: "HEVC (H.265)" },
      { value: "h264", label: "H.264" },
    ]
    const caps = capabilities()
    if (!caps) return base
    const options = base.filter((option) =>
      caps.allowed_video_codecs.includes(option.value),
    )
    const hasAV1 =
      caps.allowed_video_codecs.includes("av1") &&
      (caps.available_encoders.includes("libsvtav1") ||
        caps.available_encoders.includes("av1_nvenc"))
    if (hasAV1) options.push({ value: "av1", label: "AV1" })
    return options.length > 0 ? options : base
  }

  const gpuAvailable = () =>
    codec() === "av1" && (capabilities()?.av1_nvenc.available ?? false)

  const encoderOptions = () => {
    const options = [
      { value: "auto", label: t("manage.encode_batch.encoder_auto") },
      { value: "cpu", label: t("manage.encode_batch.encoder_cpu") },
    ]
    if (gpuAvailable() && capabilities()?.allowed_encoders.includes("nvenc")) {
      options.push({
        value: "nvenc",
        label: t("manage.encode_batch.gpu_nvenc"),
      })
    }
    return options
  }

  const usesGpuNow = () => {
    if (codec() !== "av1") return false
    if (videoEncoder() === "cpu") return false
    return gpuAvailable()
  }

  const resolvedEncoderName = () => {
    if (codec() === "av1") return usesGpuNow() ? "av1_nvenc" : "libsvtav1"
    return codec() === "hevc" ? "libx265" : "libx264"
  }

  const presetHint = () =>
    capabilities()?.preset_map?.[resolvedEncoderName()]?.[preset()]

  const changeCodec = (value: string) => {
    setCodec(value)
    if (value !== "av1" && videoEncoder() === "nvenc") {
      setVideoEncoder("auto")
    }
  }

  const applyWatcherStatus = (status: EncodeWatcherStatus) => {
    setWatcherStatus(status)
    setAutoEnabled(status.auto_enabled)
    if (status.input_dir) setInputDir(status.input_dir)
    if (status.output_dir) setOutputDir(status.output_dir)
    if (status.extensions) setExtensions(status.extensions)
    setRecursive(status.recursive)
    const profile = status.profile
    if (profile) {
      if (profile.video_codec) setCodec(profile.video_codec)
      if (profile.video_encoder) setVideoEncoder(profile.video_encoder)
      if (typeof profile.gpu_cq === "number") setGpuCq(profile.gpu_cq)
      if (typeof profile.crf === "number") setCrf(profile.crf)
      if (profile.preset) setPreset(profile.preset)
      if (profile.audio_mode) setAudioMode(profile.audio_mode)
      if (profile.subtitle_mode) setSubtitleMode(profile.subtitle_mode)
      if (typeof profile.delete_source === "boolean") {
        setDeleteSource(profile.delete_source)
      }
    }
  }

  const loadWatcher = async () => {
    const resp = await getEncodeWatcher()
    if (resp.code === 200 && resp.data) {
      applyWatcherStatus(resp.data)
    }
  }

  const loadWatcherItems = async () => {
    const resp = await listEncodeWatcherItems({ page: 1, page_size: 20 })
    if (resp.code === 200) {
      setWatcherItems(resp.data?.items ?? [])
    }
  }

  const watcherBody = (auto: boolean): EncodeWatcherUpsert => ({
    input_dir: standardizePath(inputDir()),
    output_dir: standardizePath(outputDir()),
    extensions: Array.from(parseExtensions()),
    recursive: recursive(),
    max_depth: MAX_SCAN_DEPTH,
    auto_enabled: auto,
    profile: buildProfile(),
  })

  const saveWatcher = async (auto: boolean) => {
    setWatcherSaving(true)
    const resp = await putEncodeWatcher(watcherBody(auto))
    setWatcherSaving(false)
    if (resp.code === 200 && resp.data) {
      applyWatcherStatus(resp.data)
      notify.success(t("manage.encode_batch.auto_saved"))
      return true
    }
    notify.error(resp.message || t("manage.encode_batch.auto_save_failed"))
    return false
  }

  const onToggleAuto = async (checked: boolean) => {
    setAutoEnabled(checked)
    if (!(await saveWatcher(checked))) {
      setAutoEnabled(!checked)
    }
  }

  const scanWatcherNow = async () => {
    setWatcherScanning(true)
    const resp = await scanEncodeWatcher()
    setWatcherScanning(false)
    if (resp.code === 200) {
      if (resp.data?.status) {
        applyWatcherStatus(resp.data.status)
      } else {
        await loadWatcher()
      }
      await loadWatcherItems()
    } else {
      notify.error(resp.message || t("manage.encode_batch.auto_save_failed"))
    }
  }

  const retryWatcherItem = async (id: number) => {
    setRetryingItemId(id)
    const resp = await retryEncodeWatcherItem(id)
    setRetryingItemId(0)
    if (resp.code === 200) {
      await loadWatcherItems()
      await loadWatcher()
    } else {
      notify.error(resp.message)
    }
  }

  const deleteWatcherItem = async (id: number) => {
    setDeletingItemId(id)
    const resp = await deleteEncodeWatcherItem(id)
    setDeletingItemId(0)
    if (resp.code === 200) {
      await loadWatcherItems()
      await loadWatcher()
    } else {
      notify.error(resp.message)
    }
  }

  const clearFinishedWatcherItems = async () => {
    if (!window.confirm(t("manage.encode_batch.watcher_clear_confirm"))) {
      return
    }
    setClearingItems(true)
    const resp = await clearEncodeWatcherItems()
    setClearingItems(false)
    if (resp.code === 200) {
      const deleted = resp.data?.deleted ?? 0
      notify.success(
        t("manage.encode_batch.watcher_clear_done", { count: deleted }),
      )
      await loadWatcherItems()
      await loadWatcher()
    } else {
      notify.error(resp.message)
    }
  }

  const watcherStatusLabel = (status: string) => {
    switch (status) {
      case "waiting":
        return t("manage.encode_batch.watcher_waiting")
      case "validating":
        return t("manage.encode_batch.watcher_validating")
      case "ready":
        return t("manage.encode_batch.watcher_ready")
      case "queued":
        return t("manage.encode_batch.watcher_queued")
      case "done":
        return t("manage.encode_batch.watcher_done")
      case "rejected":
        return t("manage.encode_batch.watcher_rejected")
      default:
        return status
    }
  }

  const formatWatcherTime = (value?: string | null) =>
    value ? new Date(value).toLocaleString() : "-"

  const isPending = (path: string) =>
    pending().some((item) => item.path === path)

  // Self-scheduling poller (mirrors Encode.tsx pattern, component-local).
  // Tick body: refresh watcher items, then flush the pending submit queue.
  // Never calls loadWatcher()/applyWatcherStatus() here — that would clobber
  // unsaved form edits.
  let refreshing = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  const NON_TERMINAL_WATCHER_STATUSES = new Set([
    "waiting",
    "validating",
    "ready",
    "queued",
  ])

  const schedule = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    if (disposed) return
    if (typeof document !== "undefined" && document.hidden) return
    const hasPendingQueue = pending().length > 0
    const hasNonTerminalItem = watcherItems().some((item) =>
      NON_TERMINAL_WATCHER_STATUSES.has(item.status),
    )
    const delay = hasPendingQueue || hasNonTerminalItem ? 3000 : 15000
    timer = setTimeout(() => {
      if (typeof document !== "undefined" && document.hidden) return
      void runTick()
    }, delay)
  }

  const runTick = async () => {
    if (refreshing) return
    refreshing = true
    try {
      await loadWatcherItems()
      await flushPending(false)
    } finally {
      refreshing = false
      schedule()
    }
  }

  const visibilityHandler = () => {
    if (typeof document !== "undefined" && document.hidden) {
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      return
    }
    void runTick()
  }
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", visibilityHandler)
  }

  void loadCapabilities()
  void loadWatcher()
  void runTick()

  onCleanup(() => {
    disposed = true
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", visibilityHandler)
    }
  })

  const headerProps = {
    fontWeight: "bold",
    fontSize: "$sm",
    color: "$neutral11",
  }

  return (
    <VStack w="$full" alignItems="start" spacing="$4" maxW="1000px">
      <Heading size="lg">{t("manage.encode_batch.title")}</Heading>
      <Text fontSize="$sm" color="$neutral11">
        {t("manage.encode_batch.desc")}
      </Text>

      <VStack
        w="$full"
        spacing="$4"
        p={{ "@initial": "$3", "@md": "$4" }}
        borderWidth="1px"
        borderColor="$neutral4"
        rounded="$lg"
      >
        <VStack w="$full" alignItems="start" spacing="$2">
          <Text fontWeight="bold">{t("manage.encode_batch.input_folder")}</Text>
          <FolderPicker value={inputDir()} onChange={changeInput} />
        </VStack>

        <VStack w="$full" alignItems="start" spacing="$2">
          <Text fontWeight="bold">
            {t("manage.encode_batch.output_folder")}
          </Text>
          <FolderPicker value={outputDir()} onChange={setOutputDir} />
        </VStack>

        <Show when={sameDir()}>
          <Box
            w="$full"
            p="$3"
            rounded="$md"
            bgColor="$warning3"
            color="$warning11"
          >
            <Text fontSize="$sm">
              {t("manage.encode_batch.replace_warning")}
            </Text>
            <Show when={!deleteSource()}>
              <Text fontSize="$sm" fontWeight="bold" mt="$1">
                {t("manage.encode_batch.delete_source_required")}
              </Text>
            </Show>
          </Box>
        </Show>

        <HStack w="$full" spacing="$4" flexWrap="wrap" alignItems="flex-end">
          <Checkbox
            checked={recursive()}
            onChange={(e) => setRecursive(e.currentTarget.checked)}
          >
            {t("manage.encode_batch.recursive")}
          </Checkbox>
          <FormControl
            w={{ "@initial": "$full", "@sm": "16rem" }}
            display="flex"
            flexDirection="column"
          >
            <FormLabel for="encode-batch-extensions">
              {t("manage.encode_batch.extensions")}
            </FormLabel>
            <Input
              id="encode-batch-extensions"
              value={extensions()}
              onInput={(e) => setExtensions(e.currentTarget.value)}
            />
          </FormControl>
        </HStack>

        <HStack w="$full" spacing="$3" flexWrap="wrap" alignItems="center">
          <Button
            colorScheme="accent"
            loading={scanning()}
            disabled={scanning() || starting()}
            onClick={() => scan()}
          >
            {scanning()
              ? t("manage.encode_batch.scanning")
              : t("manage.encode_batch.scan")}
          </Button>
          <Show when={scanned()}>
            <Text fontSize="$sm" color="$neutral11">
              {t("manage.encode_batch.files_found", {
                count: files().length,
              })}
            </Text>
          </Show>
          <Show when={pending().length > 0}>
            <Text fontSize="$sm" color="$neutral11">
              {t("manage.encode_batch.waiting_slot", {
                count: pending().length,
              })}
            </Text>
          </Show>
          <Button
            loading={starting()}
            disabled={
              starting() ||
              pending().length > 0 ||
              files().length === 0 ||
              (sameDir() && !deleteSource())
            }
            onClick={() => startAll()}
          >
            {t("manage.encode_batch.start")}
          </Button>
        </HStack>

        <VStack w="$full" alignItems="start" spacing="$2" pt="$2">
          <HStack spacing="$3" alignItems="center" flexWrap="wrap">
            <Checkbox
              checked={autoEnabled()}
              onChange={(e) => void onToggleAuto(e.currentTarget.checked)}
            >
              {t("manage.encode_batch.auto_encode")}
            </Checkbox>
            <Show when={watcherStatus()?.paused_reason}>
              <Badge colorScheme="warning">
                {t("manage.encode_batch.watcher_paused")}
              </Badge>
            </Show>
            <Show
              when={
                !watcherStatus()?.paused_reason && watcherStatus()?.auto_enabled
              }
            >
              <Badge colorScheme="success">
                {t("manage.encode_batch.auto_enabled")}
              </Badge>
            </Show>
          </HStack>
          <Text fontSize="$sm" color="$neutral11">
            {t("manage.encode_batch.auto_encode_desc")}
          </Text>
          <Show when={watcherStatus()}>
            {(status) => (
              <VStack w="$full" alignItems="start" spacing="$1">
                <HStack spacing="$3" flexWrap="wrap">
                  <Text fontSize="$sm" color="$neutral11">
                    {t("manage.encode_batch.watcher_last_scan")}:{" "}
                    {formatWatcherTime(status().last_scan_at)}
                  </Text>
                  <Text fontSize="$sm" color="$neutral11">
                    {t("manage.encode_batch.watcher_next_scan")}:{" "}
                    {formatWatcherTime(status().next_scan_at)}
                  </Text>
                </HStack>
                <HStack spacing="$2" flexWrap="wrap">
                  <Badge colorScheme="neutral">
                    {t("manage.encode_batch.watcher_waiting")}:{" "}
                    {status().counts?.waiting ?? 0}
                  </Badge>
                  <Badge colorScheme="info">
                    {t("manage.encode_batch.watcher_ready")}:{" "}
                    {status().counts?.ready ?? 0}
                  </Badge>
                  <Badge colorScheme="info">
                    {t("manage.encode_batch.watcher_queued")}:{" "}
                    {status().counts?.queued ?? 0}
                  </Badge>
                  <Badge colorScheme="success">
                    {t("manage.encode_batch.watcher_done")}:{" "}
                    {status().counts?.done ?? 0}
                  </Badge>
                  <Badge colorScheme="danger">
                    {t("manage.encode_batch.watcher_rejected")}:{" "}
                    {status().counts?.rejected ?? 0}
                  </Badge>
                </HStack>
                <Show when={status().paused_reason === "UNRELIABLE_METADATA"}>
                  <Text fontSize="$sm" color="$warning11">
                    {t("manage.encode_batch.watcher_unreliable_metadata")}
                  </Text>
                </Show>
                <Show when={status().last_error}>
                  <Text
                    fontSize="$sm"
                    color="$danger11"
                    css={{ wordBreak: "break-all" }}
                  >
                    {status().last_error}
                  </Text>
                </Show>
              </VStack>
            )}
          </Show>
          <HStack spacing="$2" flexWrap="wrap">
            <Button
              size="sm"
              colorScheme="neutral"
              loading={watcherSaving()}
              onClick={() => void saveWatcher(autoEnabled())}
            >
              {t("manage.encode_batch.watcher_save")}
            </Button>
            <Button
              size="sm"
              colorScheme="neutral"
              loading={watcherScanning()}
              onClick={() => void scanWatcherNow()}
            >
              {t("manage.encode_batch.watcher_scan_now")}
            </Button>
            <Button
              size="sm"
              colorScheme="accent"
              onClick={() => to("/@manage/tasks/encode")}
            >
              {t("manage.encode_batch.view_jobs_on_encode_page")}
            </Button>
            <Button
              size="sm"
              colorScheme="danger"
              variant="outline"
              loading={clearingItems()}
              disabled={
                clearingItems() ||
                !(
                  (watcherStatus()?.counts?.done ?? 0) +
                    (watcherStatus()?.counts?.rejected ?? 0) >
                    0 ||
                  watcherItems().some(
                    (i) => i.status === "done" || i.status === "rejected",
                  )
                )
              }
              onClick={() => void clearFinishedWatcherItems()}
            >
              {t("manage.encode_batch.watcher_clear_finished")}
            </Button>
          </HStack>
          <Show when={watcherItems().length > 0}>
            <VStack w="$full" spacing="$1">
              <For each={watcherItems()}>
                {(item) => (
                  <HStack
                    w="$full"
                    spacing="$2"
                    alignItems="center"
                    flexWrap="wrap"
                  >
                    <Badge colorScheme={statusColor(item.status)}>
                      {watcherStatusLabel(item.status)}
                    </Badge>
                    <Text
                      fontSize="$sm"
                      fontFamily="$mono"
                      css={{ wordBreak: "break-all" }}
                      flex="1"
                    >
                      {item.source_path}
                    </Text>
                    <Show when={item.job_status}>
                      <Text fontSize="$xs" color="$neutral11">
                        {item.job_status}
                      </Text>
                    </Show>
                    <Show when={item.status === "rejected"}>
                      <Button
                        size="xs"
                        colorScheme="accent"
                        loading={retryingItemId() === item.id}
                        onClick={() => void retryWatcherItem(item.id)}
                      >
                        {t("manage.encode_batch.watcher_retry")}
                      </Button>
                    </Show>
                    <Show
                      when={
                        item.status === "done" || item.status === "rejected"
                      }
                    >
                      <Button
                        size="xs"
                        colorScheme="danger"
                        loading={deletingItemId() === item.id}
                        onClick={() => void deleteWatcherItem(item.id)}
                      >
                        {t("manage.encode_batch.watcher_delete")}
                      </Button>
                    </Show>
                    <Show when={item.last_error}>
                      <Text
                        fontSize="$xs"
                        color="$danger11"
                        css={{ wordBreak: "break-all" }}
                      >
                        {item.last_error}
                      </Text>
                    </Show>
                  </HStack>
                )}
              </For>
            </VStack>
          </Show>
        </VStack>

        <Show when={files().length > 0}>
          <VStack
            w="$full"
            spacing="$1"
            p="$1"
            shadow="$md"
            rounded="$lg"
            overflowX="auto"
          >
            <HStack w="$full" minW="640px" spacing="$2" p="$2">
              <Text flex="1" {...headerProps}>
                {t("global.name")}
              </Text>
              <Text w="6rem" {...headerProps}>
                {t("manage.encode_batch.size")}
              </Text>
              <Text w="12rem" {...headerProps}>
                {t("manage.encode_batch.result")}
              </Text>
            </HStack>
            <For each={files()}>
              {(file) => (
                <HStack
                  w="$full"
                  minW="640px"
                  spacing="$2"
                  p="$2"
                  alignItems="center"
                  borderTopWidth="1px"
                  borderColor="$neutral4"
                >
                  <VStack flex="1" alignItems="start" spacing="0">
                    <Text fontSize="$sm" fontWeight="bold">
                      {file.name}
                    </Text>
                    <Text
                      fontSize="$xs"
                      color="$neutral11"
                      fontFamily="$mono"
                      css={{ wordBreak: "break-all" }}
                    >
                      {file.path}
                    </Text>
                  </VStack>
                  <Text w="6rem" fontSize="$sm">
                    {getFileSize(file.size)}
                  </Text>
                  <Box w="12rem">
                    <Show
                      when={results()[file.path]}
                      fallback={
                        <Show when={isPending(file.path)}>
                          <Badge colorScheme="neutral">
                            {t("manage.encode_batch.waiting")}
                          </Badge>
                        </Show>
                      }
                    >
                      {(result) => (
                        <VStack alignItems="start" spacing="0">
                          <Badge
                            colorScheme={result().ok ? "success" : "danger"}
                            title={result().message}
                          >
                            {result().ok
                              ? t("manage.encode_batch.queued")
                              : t("manage.encode_batch.failed")}
                          </Badge>
                          <Show when={!result().ok && result().message}>
                            <Text
                              fontSize="$xs"
                              color="$danger11"
                              title={result().message}
                              css={{ wordBreak: "break-all" }}
                            >
                              {result().message}
                            </Text>
                          </Show>
                        </VStack>
                      )}
                    </Show>
                  </Box>
                </HStack>
              )}
            </For>
          </VStack>
        </Show>

        <Show when={scanned() && files().length === 0}>
          <Text color="$neutral11">{t("manage.encode_batch.no_files")}</Text>
        </Show>

        <VStack w="$full" alignItems="start" spacing="$3" pt="$2">
          <Heading size="lg">{t("manage.encode_batch.profile")}</Heading>
          <HStack w="$full" spacing="$3" flexWrap="wrap" alignItems="flex-end">
            <FormControl w="10rem">
              <FormLabel for="encode-batch-codec">
                {t("manage.encode_batch.codec")}
              </FormLabel>
              <SelectWrapper
                value={codec()}
                onChange={changeCodec}
                options={codecOptions()}
              />
            </FormControl>

            <FormControl w="10rem">
              <FormLabel for="encode-batch-encoder">
                {t("manage.encode_batch.video_encoder")}
              </FormLabel>
              <SelectWrapper
                value={videoEncoder()}
                onChange={setVideoEncoder}
                options={encoderOptions()}
              />
            </FormControl>

            <FormControl w="8rem">
              <FormLabel for="encode-batch-crf">
                {usesGpuNow()
                  ? t("manage.encode_batch.gpu_cq")
                  : t("manage.encode_batch.crf")}
              </FormLabel>
              <Input
                id="encode-batch-crf"
                type="number"
                min="0"
                max="51"
                value={usesGpuNow() ? gpuCq() : crf()}
                onInput={(e) => {
                  const value = Number(e.currentTarget.value)
                  const clamped = Number.isFinite(value)
                    ? Math.max(0, Math.min(51, Math.round(value)))
                    : 0
                  if (usesGpuNow()) {
                    setGpuCq(clamped)
                  } else {
                    setCrf(clamped)
                  }
                }}
              />
            </FormControl>

            <FormControl w="10rem">
              <FormLabel for="encode-batch-preset">
                {t("manage.encode_batch.preset")}
              </FormLabel>
              <SelectWrapper
                value={preset()}
                onChange={setPreset}
                options={[
                  { value: "fast", label: "fast" },
                  { value: "medium", label: "medium" },
                  { value: "slow", label: "slow" },
                ]}
              />
              <Show when={presetHint() !== undefined}>
                <Text fontSize="$xs" color="$neutral11">
                  {t("manage.encode_batch.preset_hint", {
                    preset: preset(),
                    resolved: String(presetHint()),
                  })}
                </Text>
              </Show>
            </FormControl>

            <FormControl w="10rem">
              <FormLabel for="encode-batch-audio">
                {t("manage.encode_batch.audio_mode")}
              </FormLabel>
              <SelectWrapper
                value={audioMode()}
                onChange={setAudioMode}
                options={[
                  { value: "single", label: "single" },
                  { value: "multi", label: "multi" },
                  { value: "all", label: "all" },
                  { value: "none", label: "none" },
                ]}
              />
            </FormControl>

            <FormControl w="10rem">
              <FormLabel for="encode-batch-subtitle">
                {t("manage.encode_batch.subtitle_mode")}
              </FormLabel>
              <SelectWrapper
                value={subtitleMode()}
                onChange={setSubtitleMode}
                options={[
                  { value: "hard", label: "hard" },
                  { value: "soft", label: "soft" },
                  { value: "none", label: "none" },
                ]}
              />
            </FormControl>

            <Checkbox
              checked={deleteSource()}
              onChange={(e) => setDeleteSource(e.currentTarget.checked)}
            >
              {t("manage.encode_batch.delete_source")}
            </Checkbox>
          </HStack>
          <Show when={codec() === "av1" && !gpuAvailable()}>
            <Text fontSize="$xs" color="$warning11">
              {t("manage.encode_batch.gpu_unavailable_hint", {
                reason: capabilities()?.av1_nvenc.reason ?? "",
              })}
            </Text>
          </Show>
        </VStack>
      </VStack>
    </VStack>
  )
}

export default EncodeBatch

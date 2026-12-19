import {
  Box,
  Button,
  Checkbox,
  FormControl,
  FormLabel,
  HStack,
  Input,
  Switch,
  Text,
  VStack,
  useColorMode,
} from "@hope-ui/solid"
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import { FolderPicker, SelectWrapper } from "~/components"
import { useManageTitle, useRouter, useT } from "~/hooks"
import { Resp } from "~/types"
import type { EncodeCapabilities } from "~/types/encode"
import type {
  EncodeWatcherItem,
  EncodeWatcherProfile,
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
import { sortWatcherItems } from "~/utils/taskOrder"
import {
  mergeWatcherProfile,
  normalizeWatcherExtensions,
  watcherPollDelay,
} from "~/utils/encodeWatcher"
import { createRequestSequence } from "~/utils/request-sequence"
import {
  darkPalette,
  taskCssVars,
  statusBorderColor,
  TaskButtonRow,
  lightPalette,
  toneStyles,
} from "./taskUi"
import type { BadgeTone, Palette } from "./taskUi"

interface ScannedFile {
  path: string
  name: string
  size: number
}

interface FileResult {
  ok: boolean
  message: string
}

interface PendingFile {
  path: string
  dstDir: string
  profile: EncodeWatcherProfile
}

const DEFAULT_EXTENSIONS = "mkv,mp4,avi,webm"
const MAX_SCAN_DEPTH = 3
const MAX_SCAN_FILES = 500

const watcherTone = (status: string): BadgeTone => {
  switch (status) {
    case "rejected":
      return "rose"
    case "done":
      return "emerald"
    case "queued":
      return "blue"
    case "ready":
      return "sky"
    case "waiting":
    case "paused":
    case "validating":
      return "amber"
    default:
      return "neutral"
  }
}

const separatePath = (path: string) => {
  const index = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"))
  if (index < 0) {
    return { name: path, dir: "/" }
  }
  return {
    name: path.slice(index + 1) || path,
    dir: path.slice(0, index + 1) || "/",
  }
}

const watcherCountItems: { key: string; label: string; tone: BadgeTone }[] = [
  { key: "waiting", label: "watcher_waiting", tone: "neutral" },
  { key: "ready", label: "watcher_ready", tone: "sky" },
  { key: "queued", label: "watcher_queued", tone: "blue" },
  { key: "done", label: "watcher_done", tone: "emerald" },
  { key: "rejected", label: "watcher_rejected", tone: "rose" },
]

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
  const [watcherProfile, setWatcherProfile] =
    createSignal<EncodeWatcherProfile>({})
  const [watcherItems, setWatcherItems] = createSignal<EncodeWatcherItem[]>([])
  const [autoEnabled, setAutoEnabled] = createSignal(false)
  const watcherStatusSeq = createRequestSequence()
  const watcherItemsSeq = createRequestSequence()
  const [watcherSaving, setWatcherSaving] = createSignal(false)
  const [watcherScanning, setWatcherScanning] = createSignal(false)
  const [retryingItemId, setRetryingItemId] = createSignal(0)
  const [deletingItemId, setDeletingItemId] = createSignal(0)
  const [clearingItems, setClearingItems] = createSignal(false)
  const [selectedPaths, setSelectedPaths] = createSignal<Set<string>>(new Set())
  const [watcherFilter, setWatcherFilter] = createSignal("")
  const [watcherShowAll, setWatcherShowAll] = createSignal(false)
  // After the server reports its per-user job quota (HTTP 429), wait before
  // retrying so a large batch drains automatically instead of flooding it.
  let retryAt = 0

  const { colorMode } = useColorMode()
  const palette = createMemo<Palette>(() =>
    colorMode() === "light" ? lightPalette : darkPalette,
  )
  const p = palette
  const cssVars = () => taskCssVars(p())

  const selectedFiles = () =>
    files().filter((file) => selectedPaths().has(file.path))
  const allSelected = () =>
    files().length > 0 &&
    files().every((file) => selectedPaths().has(file.path))
  const toggleFile = (path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev)
      if (next.has(path)) {
        next.delete(path)
      } else {
        next.add(path)
      }
      return next
    })
  }
  const toggleSelectAll = () => {
    setSelectedPaths(
      allSelected()
        ? new Set<string>()
        : new Set(files().map((file) => file.path)),
    )
  }

  const filteredWatcherItems = () => {
    const filter = watcherFilter()
    if (!filter) return watcherItems()
    return watcherItems().filter((item) =>
      filter === "waiting"
        ? item.status === "waiting" || item.status === "validating"
        : item.status === filter,
    )
  }
  const visibleWatcherItems = () => {
    const list = filteredWatcherItems()
    return watcherShowAll() ? list : list.slice(0, 4)
  }
  const toggleWatcherFilter = (key: string) => {
    setWatcherFilter((prev) => (prev === key ? "" : key))
    setWatcherShowAll(false)
  }

  const sameDir = () =>
    standardizePath(inputDir()) === standardizePath(outputDir())

  const watcherDirty = () => {
    const status = watcherStatus()
    if (!status) return false
    const profile = status.profile ?? {}
    return Boolean(
      (status.input_dir && standardizePath(inputDir()) !== status.input_dir) ||
      (status.output_dir &&
        standardizePath(outputDir()) !== status.output_dir) ||
      (status.extensions &&
        normalizeWatcherExtensions(extensions()) !==
          normalizeWatcherExtensions(status.extensions)) ||
      recursive() !== status.recursive ||
      (profile.video_codec && codec() !== profile.video_codec) ||
      (profile.video_encoder && videoEncoder() !== profile.video_encoder) ||
      (typeof profile.gpu_cq === "number" && gpuCq() !== profile.gpu_cq) ||
      (typeof profile.crf === "number" && crf() !== profile.crf) ||
      (profile.preset && preset() !== profile.preset) ||
      (profile.audio_mode && audioMode() !== profile.audio_mode) ||
      (profile.subtitle_mode && subtitleMode() !== profile.subtitle_mode) ||
      (typeof profile.delete_source === "boolean" &&
        deleteSource() !== profile.delete_source),
    )
  }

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
    setSelectedPaths(new Set<string>())
    setPending([])
    setResults({})
    try {
      await walk(root, 0)
      setFiles(found)
      setSelectedPaths(new Set(found.map((file) => file.path)))
      if (capped) {
        notify.info(
          t("manage.encode_batch.limit_reached", { count: MAX_SCAN_FILES }),
        )
      } else if (found.length === 0) {
        notify.info(t("manage.encode_batch.no_files"))
      }
    } catch (e) {
      setFiles(found)
      setSelectedPaths(new Set(found.map((file) => file.path)))
      notify.error(e instanceof Error ? e.message : String(e))
    } finally {
      setScanned(true)
      setScanning(false)
    }
  }

  const buildProfile = (): EncodeWatcherProfile =>
    mergeWatcherProfile(watcherProfile(), {
      video_codec: codec(),
      video_encoder: videoEncoder(),
      gpu_cq: gpuCq(),
      crf: crf(),
      preset: preset(),
      audio_mode: audioMode(),
      subtitle_mode: subtitleMode(),
      delete_source: deleteSource(),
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
        [item.path]: {
          ok,
          message: ok
            ? t("manage.encode_batch.queued")
            : resp.message ||
              t("manage.encode_batch.start_failed", { count: 1 }),
        },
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
    const targets = selectedFiles()
    if (targets.length === 0) {
      notify.warning(t("manage.encode_batch.no_files_selected"))
      return
    }
    if (sameDir() && !deleteSource()) {
      notify.warning(t("manage.encode_batch.delete_source_required"))
      return
    }
    retryAt = 0
    const dstDir = standardizePath(outputDir())
    const profile = buildProfile()
    setPending(targets.map((file) => ({ path: file.path, dstDir, profile })))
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
    setWatcherProfile(status.profile ?? {})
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

  // Update only server-owned status/profile snapshot; never touch the form
  // signals so unsaved edits survive polls and item actions.
  const applyWatcherServerStatus = (status: EncodeWatcherStatus) => {
    setWatcherStatus(status)
    setWatcherProfile(status.profile ?? {})
    setAutoEnabled(status.auto_enabled)
  }

  const loadWatcher = async () => {
    const token = watcherStatusSeq.next()
    const resp = await getEncodeWatcher()
    if (resp.code === 200 && resp.data && watcherStatusSeq.isCurrent(token)) {
      applyWatcherStatus(resp.data)
    }
  }

  const refreshWatcherStatus = async () => {
    const token = watcherStatusSeq.next()
    const resp = await getEncodeWatcher()
    if (resp.code === 200 && resp.data && watcherStatusSeq.isCurrent(token)) {
      applyWatcherServerStatus(resp.data)
    }
  }

  const loadWatcherItems = async () => {
    const token = watcherItemsSeq.next()
    const resp = await listEncodeWatcherItems({ page: 1, page_size: 20 })
    if (resp.code === 200 && watcherItemsSeq.isCurrent(token)) {
      setWatcherItems(sortWatcherItems(resp.data?.items ?? []))
    }
  }

  const watcherBody = (auto: boolean): EncodeWatcherUpsert => ({
    input_dir: standardizePath(inputDir()),
    output_dir: standardizePath(outputDir()),
    extensions: Array.from(parseExtensions()),
    recursive: recursive(),
    max_depth: Math.max(1, watcherStatus()?.max_depth || MAX_SCAN_DEPTH),
    auto_enabled: auto,
    profile: buildProfile(),
  })

  const saveWatcher = async (auto: boolean) => {
    watcherStatusSeq.next()
    setWatcherSaving(true)
    const resp = await putEncodeWatcher(watcherBody(auto))
    watcherStatusSeq.next()
    setWatcherSaving(false)
    if (resp.code === 200 && resp.data) {
      applyWatcherStatus(resp.data)
      watcherItemsSeq.next()
      await loadWatcherItems()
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
    watcherStatusSeq.next()
    watcherItemsSeq.next()
    setWatcherScanning(true)
    const resp = await scanEncodeWatcher()
    watcherStatusSeq.next()
    watcherItemsSeq.next()
    setWatcherScanning(false)
    if (resp.code === 200) {
      if (resp.data?.status) {
        applyWatcherServerStatus(resp.data.status)
      } else {
        await refreshWatcherStatus()
      }
      await loadWatcherItems()
    } else {
      notify.error(resp.message || t("manage.encode_batch.auto_save_failed"))
    }
  }

  const retryWatcherItem = async (id: number) => {
    watcherStatusSeq.next()
    watcherItemsSeq.next()
    setRetryingItemId(id)
    const resp = await retryEncodeWatcherItem(id)
    watcherStatusSeq.next()
    watcherItemsSeq.next()
    setRetryingItemId(0)
    if (resp.code === 200) {
      notify.success(t("manage.encode_batch.watcher_retry_ready"))
      await loadWatcherItems()
      await refreshWatcherStatus()
    } else {
      notify.error(resp.message)
    }
  }

  const deleteWatcherItem = async (id: number) => {
    if (!window.confirm(t("manage.encode_batch.watcher_delete_confirm"))) {
      return
    }
    watcherStatusSeq.next()
    watcherItemsSeq.next()
    setDeletingItemId(id)
    const resp = await deleteEncodeWatcherItem(id)
    watcherStatusSeq.next()
    watcherItemsSeq.next()
    setDeletingItemId(0)
    if (resp.code === 200) {
      await loadWatcherItems()
      await refreshWatcherStatus()
    } else {
      notify.error(resp.message)
    }
  }

  const clearFinishedWatcherItems = async () => {
    if (!window.confirm(t("manage.encode_batch.watcher_clear_confirm"))) {
      return
    }
    watcherStatusSeq.next()
    watcherItemsSeq.next()
    setClearingItems(true)
    const resp = await clearEncodeWatcherItems()
    watcherStatusSeq.next()
    watcherItemsSeq.next()
    setClearingItems(false)
    if (resp.code === 200) {
      const deleted = resp.data?.deleted ?? 0
      notify.success(
        t("manage.encode_batch.watcher_clear_done", { count: deleted }),
      )
      await loadWatcherItems()
      await refreshWatcherStatus()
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
    const delay = watcherPollDelay(
      hasPendingQueue,
      hasNonTerminalItem,
      autoEnabled(),
    )
    timer = setTimeout(() => {
      if (typeof document !== "undefined" && document.hidden) return
      void runTick()
    }, delay)
  }

  const runTick = async () => {
    if (refreshing) return
    refreshing = true
    try {
      await Promise.all([loadWatcherItems(), refreshWatcherStatus()])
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
  // Initial full load must finish before the poller starts: refreshWatcherStatus
  // shares watcherStatusSeq and would otherwise invalidate the load response
  // before applyWatcherStatus can populate the form from the server snapshot.
  void loadWatcher().finally(() => {
    if (!disposed) {
      void runTick()
    }
  })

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

  const fileTone = (file: ScannedFile): BadgeTone | undefined => {
    const result = results()[file.path]
    if (result) {
      return result.ok ? "emerald" : "rose"
    }
    return isPending(file.path) ? "amber" : undefined
  }

  const fileBorder = (file: ScannedFile) => {
    const tone = fileTone(file)
    return tone ? statusBorderColor(tone, p()) : p().borderSoft
  }

  const fileResult = (file: ScannedFile) => {
    const result = results()[file.path]
    if (result) return result.message
    return isPending(file.path) ? t("manage.encode_batch.queued") : ""
  }

  const fileResultColor = (file: ScannedFile) => {
    const result = results()[file.path]
    if (!result) return p().muted
    return result.ok ? p().emeraldText : p().roseText
  }

  return (
    <Box
      w="$full"
      maxW="1152px"
      mx="auto"
      style={cssVars() as any}
      css={{
        "& .hope-input": {
          height: "36px",
          minHeight: "36px",
          padding: "0 10px",
          fontSize: "12px",
          borderRadius: "8px",
          backgroundColor: "var(--eb-input)",
          border: "1px solid var(--eb-border)",
          color: "var(--eb-text)",
        },
        "& .hope-input:focus": {
          borderColor: "var(--eb-indigo)",
        },
        "& #encode-batch-extensions, & #encode-batch-crf": {
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontWeight: 500,
        },
        "& .hope-select__trigger": {
          height: "36px",
          minHeight: "36px",
          padding: "0 10px",
          fontSize: "12px",
          fontWeight: 500,
          borderRadius: "8px",
          backgroundColor: "var(--eb-input)",
          border: "1px solid var(--eb-border)",
          color: "var(--eb-text)",
        },
        "& .hope-form-label": {
          marginBottom: "4px",
          fontSize: "11px",
          fontWeight: 500,
          color: "var(--eb-muted)",
        },
        "& .hope-icon-button": {
          width: "36px",
          height: "36px",
          minWidth: "36px",
          minHeight: "36px",
          borderRadius: "8px",
          border: "1px solid var(--eb-indigo-border)",
          backgroundColor: "var(--eb-indigo-bg)",
          color: "var(--eb-indigo-text)",
        },
        "& .hope-checkbox__label": {
          fontSize: "12px",
          fontWeight: 500,
          color: "var(--eb-text-soft)",
        },
        "& .hope-switch__label": {
          fontSize: "14px",
          fontWeight: 600,
          color: "var(--eb-text)",
        },
      }}
    >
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
        <VStack
          w="$full"
          minW="0"
          alignItems="stretch"
          spacing="12px"
          p={{ "@initial": "14px", "@sm": "16px" }}
          bgColor={p().card}
          borderWidth="1px"
          borderColor={p().cardBorder}
          rounded="12px"
          shadow="$lg"
        >
          <Box
            w="$full"
            display="grid"
            gridTemplateColumns={{ "@initial": "1fr", "@sm": "1fr 1fr" }}
            gap="10px"
          >
            <VStack alignItems="stretch" spacing="4px">
              <Text fontSize="12px" fontWeight="600" color={p().textSoft}>
                {t("manage.encode_batch.input_folder")}
              </Text>
              <Box
                css={{
                  "& input.hope-input": {
                    fontFamily:
                      "ui-monospace, SFMono-Regular, Menlo, monospace",
                  },
                }}
              >
                <FolderPicker value={inputDir()} onChange={changeInput} />
              </Box>
            </VStack>
            <VStack alignItems="stretch" spacing="4px">
              <Text fontSize="12px" fontWeight="600" color={p().textSoft}>
                {t("manage.encode_batch.output_folder")}
              </Text>
              <Box
                css={{
                  "& input.hope-input": {
                    fontFamily:
                      "ui-monospace, SFMono-Regular, Menlo, monospace",
                  },
                }}
              >
                <FolderPicker value={outputDir()} onChange={setOutputDir} />
              </Box>
            </VStack>
          </Box>

          <Show when={sameDir()}>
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
            >
              <VStack alignItems="start" spacing="2px">
                <Text fontSize="11px" color="inherit" lineHeight="1.6">
                  {t("manage.encode_batch.replace_warning")}
                </Text>
                <Show when={!deleteSource()}>
                  <Text
                    fontSize="11px"
                    color="inherit"
                    fontWeight="600"
                    lineHeight="1.6"
                  >
                    {t("manage.encode_batch.delete_source_required")}
                  </Text>
                </Show>
              </VStack>
            </HStack>
          </Show>

          <Box
            w="$full"
            display="grid"
            gridTemplateColumns={{ "@initial": "1fr", "@sm": "1fr 1fr" }}
            gap="10px"
            alignItems="end"
          >
            <Box
              css={{
                "& .hope-checkbox": {
                  width: "100%",
                  minHeight: "36px",
                  padding: "0 12px",
                  gap: "8px",
                  border: "1px solid var(--eb-border-soft)",
                  borderRadius: "8px",
                  backgroundColor: "var(--eb-input)",
                  boxSizing: "border-box",
                },
              }}
            >
              <Checkbox
                checked={recursive()}
                onChange={(e) => setRecursive(e.currentTarget.checked)}
              >
                {t("manage.encode_batch.recursive")}
              </Checkbox>
            </Box>
            <FormControl>
              <FormLabel for="encode-batch-extensions">
                {t("manage.encode_batch.extensions")}
              </FormLabel>
              <Input
                id="encode-batch-extensions"
                value={extensions()}
                onInput={(e) => setExtensions(e.currentTarget.value)}
              />
            </FormControl>
          </Box>

          <Box
            w="$full"
            display="flex"
            flexWrap="wrap"
            alignItems="center"
            justifyContent="space-between"
            gap="8px"
            p="8px"
            rounded="8px"
            borderWidth="1px"
            borderColor={p().borderSoft}
            bgColor={p().actionBar}
          >
            <HStack spacing="10px" alignItems="center" flexWrap="wrap">
              <Button
                size="sm"
                colorScheme="accent"
                variant="solid"
                loading={scanning()}
                disabled={scanning() || starting()}
                onClick={() => scan()}
              >
                {scanning()
                  ? t("manage.encode_batch.scanning")
                  : t("manage.encode_batch.scan")}
              </Button>
              <Button
                size="sm"
                colorScheme="neutral"
                variant="outline"
                onClick={() => to("/@manage/tasks/encode")}
              >
                {t("manage.encode_batch.view_jobs_on_encode_page")}
              </Button>
              <Show when={scanned()}>
                <Text fontSize="12px" fontWeight="500" color={p().textSoft}>
                  {t("manage.encode_batch.files_found", {
                    count: files().length,
                  })}
                </Text>
              </Show>
              <Show when={pending().length > 0}>
                <Text fontSize="12px" color={p().muted}>
                  {t("manage.encode_batch.waiting_slot", {
                    count: pending().length,
                  })}
                </Text>
              </Show>
            </HStack>
            <Button
              size="sm"
              colorScheme="info"
              variant="solid"
              w={{ "@initial": "$full", "@sm": "auto" }}
              loading={starting()}
              disabled={
                starting() ||
                pending().length > 0 ||
                selectedPaths().size === 0 ||
                (sameDir() && !deleteSource())
              }
              onClick={() => startAll()}
            >
              {t("manage.encode_batch.start")}
            </Button>
          </Box>

          <VStack
            w="$full"
            alignItems="stretch"
            spacing="12px"
            borderTopWidth="1px"
            borderColor={p().borderSoft}
            pt="14px"
          >
            <HStack
              w="$full"
              alignItems="center"
              justifyContent="space-between"
              gap="8px"
              flexWrap="wrap"
            >
              <Box
                css={{
                  "& .hope-switch": {
                    gap: "10px",
                  },
                }}
              >
                <Switch
                  labelPlacement="end"
                  checked={autoEnabled()}
                  onChange={(e) => void onToggleAuto(e.currentTarget.checked)}
                >
                  {t("manage.encode_batch.auto_encode")}
                </Switch>
              </Box>
            </HStack>

            <Show when={watcherStatus()}>
              {(status) => (
                <VStack w="$full" alignItems="stretch" spacing="10px">
                  <Box
                    w="$full"
                    display="grid"
                    gridTemplateColumns={{
                      "@initial": "1fr",
                      "@sm": "1fr 1fr",
                    }}
                    gap={{ "@initial": "6px", "@sm": "12px" }}
                    px="12px"
                    py="8px"
                    rounded="8px"
                    borderWidth="1px"
                    borderColor={p().cardBorder}
                    bgColor={p().input}
                    fontSize="11px"
                  >
                    <HStack
                      alignItems="center"
                      justifyContent={{
                        "@initial": "space-between",
                        "@sm": "flex-start",
                      }}
                      gap="8px"
                    >
                      <HStack
                        spacing="6px"
                        alignItems="center"
                        color={p().muted}
                      >
                        <Text fontSize="11px" color={p().muted}>
                          {t("manage.encode_batch.watcher_last_scan")}:
                        </Text>
                      </HStack>
                      <Text
                        fontSize="11px"
                        fontFamily="$mono"
                        color={p().textSoft}
                      >
                        {formatWatcherTime(status().last_scan_at)}
                      </Text>
                    </HStack>
                    <HStack
                      alignItems="center"
                      justifyContent={{
                        "@initial": "space-between",
                        "@sm": "flex-end",
                      }}
                      gap="8px"
                    >
                      <Text fontSize="11px" color={p().muted}>
                        {t("manage.encode_batch.watcher_next_scan")}:
                      </Text>
                      <Text
                        fontSize="11px"
                        fontFamily="$mono"
                        color={p().textSoft}
                      >
                        {formatWatcherTime(status().next_scan_at)}
                      </Text>
                    </HStack>
                  </Box>

                  <HStack w="$full" spacing="6px" flexWrap="wrap">
                    <For each={watcherCountItems}>
                      {(item) => {
                        const c = toneStyles(item.tone, p())
                        return (
                          <Box
                            as="button"
                            type="button"
                            display="inline-flex"
                            alignItems="center"
                            gap="6px"
                            px="8px"
                            py="2px"
                            rounded="6px"
                            borderWidth="1px"
                            borderColor={c.border}
                            bgColor={c.bg}
                            color={c.text}
                            fontSize="10px"
                            fontWeight="700"
                            letterSpacing="0.025em"
                            textTransform="uppercase"
                            lineHeight="1.4"
                            cursor="pointer"
                            opacity={watcherFilter() === item.key ? 1 : 0.9}
                            boxShadow={
                              watcherFilter() === item.key
                                ? `0 0 0 2px ${c.border}`
                                : undefined
                            }
                            _hover={{ opacity: 1 }}
                            onClick={() => toggleWatcherFilter(item.key)}
                          >
                            {t(`manage.encode_batch.${item.label}`)}:{" "}
                            {status().counts?.[item.key] ?? 0}
                          </Box>
                        )
                      }}
                    </For>
                  </HStack>

                  <Show when={status().paused_reason === "UNRELIABLE_METADATA"}>
                    <Text fontSize="11px" color={p().amberText}>
                      {t("manage.encode_batch.watcher_unreliable_metadata")}
                    </Text>
                  </Show>
                  <Show when={status().last_error}>
                    <Text
                      fontSize="11px"
                      color={p().roseText}
                      css={{ wordBreak: "break-all" }}
                    >
                      {status().last_error}
                    </Text>
                  </Show>
                </VStack>
              )}
            </Show>

            <TaskButtonRow>
              <Show when={watcherDirty()}>
                <Text fontSize="11px" color={p().amberText} fontWeight="600">
                  {t("manage.encode_batch.unsaved_changes")}
                </Text>
              </Show>
              <Button
                size="sm"
                colorScheme="neutral"
                minW="0"
                loading={watcherSaving()}
                onClick={() => void saveWatcher(autoEnabled())}
              >
                <Box
                  as="span"
                  css={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {t("manage.encode_batch.watcher_save")}
                </Box>
              </Button>
              <Button
                size="sm"
                colorScheme="neutral"
                minW="0"
                loading={watcherScanning()}
                onClick={() => void scanWatcherNow()}
              >
                <Box
                  as="span"
                  css={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {t("manage.encode_batch.watcher_scan_now")}
                </Box>
              </Button>
              <Button
                size="sm"
                colorScheme="accent"
                minW="0"
                onClick={() => to("/@manage/tasks/encode")}
              >
                <Box
                  as="span"
                  css={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {t("manage.encode_batch.view_jobs_on_encode_page")}
                </Box>
              </Button>
              <Button
                size="sm"
                colorScheme="danger"
                variant="outline"
                minW="0"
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
                <Box
                  as="span"
                  css={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {t("manage.encode_batch.watcher_clear_finished")}
                </Box>
              </Button>
            </TaskButtonRow>

            <Show when={watcherItems().length > 0}>
              <VStack w="$full" alignItems="stretch" spacing="8px" pt="4px">
                <For each={visibleWatcherItems()}>
                  {(item) => {
                    const path = separatePath(item.source_path)
                    return (
                      <VStack
                        w="$full"
                        alignItems="stretch"
                        spacing="0"
                        p="10px"
                        rounded="8px"
                        borderWidth="1px"
                        borderColor={statusBorderColor(
                          watcherTone(item.status),
                          p(),
                        )}
                        bgColor={p().panel}
                        title={watcherStatusLabel(item.status)}
                      >
                        <HStack
                          w="$full"
                          alignItems="center"
                          justifyContent="space-between"
                          gap="8px"
                          flexWrap="wrap"
                        >
                          <Box />
                          <HStack
                            spacing="6px"
                            alignItems="center"
                            flexShrink={0}
                          >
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
                                item.status === "done" ||
                                item.status === "rejected"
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
                          </HStack>
                        </HStack>
                        <VStack
                          alignItems="stretch"
                          spacing="2px"
                          mt="6px"
                          minW="0"
                        >
                          <Text
                            fontSize="12px"
                            fontWeight="500"
                            color={p().text}
                            title={item.source_path}
                            css={{ wordBreak: "break-all" }}
                          >
                            {path.name}
                          </Text>
                          <HStack
                            alignItems="center"
                            justifyContent="space-between"
                            gap="8px"
                            minW="0"
                          >
                            <Text
                              fontSize="11px"
                              fontFamily="$mono"
                              color={p().subtle}
                              minW="0"
                              title={item.source_path}
                              css={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {path.dir}
                            </Text>
                            <Text
                              fontSize="11px"
                              fontFamily="$mono"
                              fontWeight="500"
                              color={p().muted}
                              flexShrink={0}
                            >
                              {getFileSize(item.source_size)}
                            </Text>
                          </HStack>
                        </VStack>
                        <Show when={item.last_error}>
                          <HStack
                            spacing="6px"
                            alignItems="flex-start"
                            mt="8px"
                            px="10px"
                            py="6px"
                            rounded="6px"
                            borderWidth="1px"
                            borderColor={p().roseBorderSoft}
                            bgColor={p().roseDeep}
                            color={p().roseText}
                            fontSize="11px"
                            lineHeight="1.4"
                          >
                            <Text
                              fontSize="11px"
                              color="inherit"
                              css={{ wordBreak: "break-words" }}
                            >
                              {item.last_error}
                            </Text>
                          </HStack>
                        </Show>
                      </VStack>
                    )
                  }}
                </For>
                <Show when={filteredWatcherItems().length > 4}>
                  <Button
                    variant="outline"
                    colorScheme="neutral"
                    size="sm"
                    w="$full"
                    onClick={() => setWatcherShowAll((value) => !value)}
                  >
                    {watcherShowAll()
                      ? t("manage.encode_batch.watcher_show_less")
                      : t("manage.encode_batch.watcher_show_all", {
                          count: filteredWatcherItems().length,
                        })}
                  </Button>
                </Show>
              </VStack>
            </Show>
          </VStack>

          <Show when={files().length > 0}>
            <VStack
              w="$full"
              alignItems="stretch"
              spacing="8px"
              borderTopWidth="1px"
              borderColor={p().borderSoft}
              pt="14px"
            >
              <HStack
                w="$full"
                alignItems="center"
                justifyContent="space-between"
                gap="8px"
                flexWrap="wrap"
              >
                <HStack spacing="8px" alignItems="center" flexWrap="wrap">
                  <Text
                    as="h3"
                    fontSize="12px"
                    fontWeight="600"
                    letterSpacing="0.05em"
                    textTransform="uppercase"
                    color={p().textSoft}
                  >
                    {t("manage.encode_batch.scanned_files", {
                      count: files().length,
                    })}
                  </Text>
                  <Text fontSize="11px" color={p().subtle}>
                    {t("manage.encode_batch.selected_count", {
                      count: selectedPaths().size,
                    })}
                  </Text>
                </HStack>
                <Button
                  variant="ghost"
                  colorScheme="neutral"
                  size="xs"
                  onClick={toggleSelectAll}
                >
                  {allSelected()
                    ? t("manage.encode_batch.deselect_all")
                    : t("manage.encode_batch.select_all")}
                </Button>
              </HStack>

              <VStack
                w="$full"
                spacing="0"
                borderWidth="1px"
                borderColor={p().cardBorder}
                rounded="8px"
                overflow="hidden"
                bgColor={p().input}
              >
                <Box
                  w="$full"
                  display={{ "@initial": "none", "@md": "grid" }}
                  gridTemplateColumns="minmax(0,1fr) 84px 140px"
                  gap="12px"
                  alignItems="center"
                  px="12px"
                  py="8px"
                  borderBottomWidth="1px"
                  borderColor={p().cardBorder}
                  bgColor={p().headerRow}
                  fontSize="11px"
                  fontWeight="600"
                  textTransform="uppercase"
                  letterSpacing="0.05em"
                  color={p().muted}
                >
                  <Text fontSize="11px" fontWeight="600" color={p().muted}>
                    {t("manage.encode_batch.col_file")}
                  </Text>
                  <Text
                    fontSize="11px"
                    fontWeight="600"
                    color={p().muted}
                    textAlign="right"
                  >
                    {t("manage.encode_batch.size")}
                  </Text>
                  <Text
                    fontSize="11px"
                    fontWeight="600"
                    color={p().muted}
                    textAlign="right"
                  >
                    {t("manage.encode_batch.result")}
                  </Text>
                </Box>
                <For each={files()}>
                  {(file, index) => (
                    <Box
                      w="$full"
                      px="12px"
                      py="10px"
                      cursor="pointer"
                      borderTopWidth={index() === 0 ? "0" : "1px"}
                      borderLeftWidth="2px"
                      borderColor={p().borderSoft}
                      css={{ borderLeftColor: fileBorder(file) }}
                      _hover={{ bgColor: p().rowHover }}
                      onClick={() => toggleFile(file.path)}
                    >
                      <HStack
                        display={{ "@initial": "flex", "@md": "none" }}
                        alignItems="flex-start"
                        spacing="10px"
                      >
                        <Box
                          pt="2px"
                          flexShrink={0}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Checkbox
                            checked={selectedPaths().has(file.path)}
                            aria-label={file.name}
                            onChange={() => toggleFile(file.path)}
                          />
                        </Box>
                        <VStack
                          alignItems="stretch"
                          spacing="4px"
                          minW="0"
                          flex="1"
                        >
                          <Text
                            fontSize="12px"
                            fontWeight="500"
                            lineHeight="1.4"
                            color={p().text}
                            title={file.path}
                            css={{ wordBreak: "break-all" }}
                          >
                            {file.name}
                          </Text>
                          <HStack
                            alignItems="center"
                            justifyContent="space-between"
                            gap="8px"
                            minW="0"
                          >
                            <Text
                              fontSize="10px"
                              fontFamily="$mono"
                              color={p().subtle}
                              minW="0"
                              title={file.path}
                              css={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {file.path}
                            </Text>
                            <HStack
                              spacing="8px"
                              alignItems="center"
                              flexShrink={0}
                            >
                              <Text
                                fontSize="11px"
                                fontFamily="$mono"
                                fontWeight="500"
                                color={p().textSoft}
                              >
                                {getFileSize(file.size)}
                              </Text>
                            </HStack>
                          </HStack>
                          <Show when={fileResult(file)}>
                            <Text
                              fontSize="10px"
                              color={fileResultColor(file)}
                              css={{ wordBreak: "break-all" }}
                            >
                              {fileResult(file)}
                            </Text>
                          </Show>
                        </VStack>
                      </HStack>

                      <Box
                        display={{ "@initial": "none", "@md": "grid" }}
                        gridTemplateColumns="minmax(0,1fr) 84px 140px"
                        gap="12px"
                        alignItems="center"
                      >
                        <HStack spacing="10px" alignItems="center" minW="0">
                          <Box
                            flexShrink={0}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Checkbox
                              checked={selectedPaths().has(file.path)}
                              aria-label={file.name}
                              onChange={() => toggleFile(file.path)}
                            />
                          </Box>
                          <VStack
                            spacing="0"
                            minW="0"
                            alignItems="stretch"
                            flex="1"
                          >
                            <Text
                              fontSize="12px"
                              fontWeight="500"
                              color={p().text}
                              title={file.path}
                              css={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {file.name}
                            </Text>
                            <Text
                              fontSize="11px"
                              fontFamily="$mono"
                              color={p().subtle}
                              title={file.path}
                              css={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {file.path}
                            </Text>
                          </VStack>
                        </HStack>
                        <Text
                          fontSize="12px"
                          fontFamily="$mono"
                          color={p().textSoft}
                          textAlign="right"
                        >
                          {getFileSize(file.size)}
                        </Text>
                        <VStack alignItems="flex-end" spacing="2px" minW="0">
                          <Show when={fileResult(file)}>
                            <Text
                              fontSize="10px"
                              color={fileResultColor(file)}
                              textAlign="right"
                              title={fileResult(file)}
                              css={{ wordBreak: "break-all" }}
                            >
                              {fileResult(file)}
                            </Text>
                          </Show>
                        </VStack>
                      </Box>
                    </Box>
                  )}
                </For>
              </VStack>
            </VStack>
          </Show>

          <Show when={scanned() && files().length === 0}>
            <Text color={p().muted} fontSize="12px">
              {t("manage.encode_batch.no_files")}
            </Text>
          </Show>
        </VStack>

        <VStack
          w="$full"
          minW="0"
          alignItems="stretch"
          spacing="0"
          p={{ "@initial": "14px", "@sm": "16px" }}
          bgColor={p().card}
          borderWidth="1px"
          borderColor={p().cardBorder}
          rounded="12px"
          shadow="$lg"
          position={{ "@initial": "static", "@xl": "sticky" }}
          top="16px"
        >
          <HStack
            w="$full"
            alignItems="center"
            justifyContent="space-between"
            gap="8px"
            pb="10px"
            mb="12px"
            borderBottomWidth="1px"
            borderColor={p().borderSoft}
          >
            <HStack spacing="8px" alignItems="center">
              <Text as="h2" fontSize="14px" fontWeight="700" color={p().text}>
                {t("manage.encode_batch.profile")}
              </Text>
            </HStack>
            <Box
              as="span"
              display="inline-flex"
              alignItems="center"
              gap="4px"
              px="8px"
              py="2px"
              rounded="6px"
              borderWidth="1px"
              borderColor={p().border}
              bgColor={p().btnSecondaryBg}
              color={p().textSoft}
              fontSize="10px"
              fontWeight="500"
            >
              {usesGpuNow()
                ? t("manage.encode_batch.profile_gpu")
                : t("manage.encode_batch.profile_cpu")}
            </Box>
          </HStack>

          <Box
            w="$full"
            display="grid"
            gridTemplateColumns="repeat(2, minmax(0, 1fr))"
            gap="10px"
          >
            <FormControl>
              <FormLabel for="encode-batch-codec">
                {t("manage.encode_batch.codec")}
              </FormLabel>
              <SelectWrapper
                value={codec()}
                onChange={changeCodec}
                options={codecOptions()}
                ariaLabel={t("manage.encode_batch.codec")}
              />
            </FormControl>
            <FormControl>
              <FormLabel for="encode-batch-encoder">
                {t("manage.encode_batch.video_encoder")}
              </FormLabel>
              <SelectWrapper
                value={videoEncoder()}
                onChange={setVideoEncoder}
                options={encoderOptions()}
                ariaLabel={t("manage.encode_batch.video_encoder")}
              />
            </FormControl>
            <FormControl>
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
            <FormControl>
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
                ariaLabel={t("manage.encode_batch.preset")}
              />
              <Show when={presetHint() !== undefined}>
                <Text
                  mt="4px"
                  fontSize="10px"
                  fontFamily="$mono"
                  color={p().muted}
                >
                  {t("manage.encode_batch.preset_hint", {
                    preset: preset(),
                    resolved: String(presetHint()),
                  })}
                </Text>
              </Show>
            </FormControl>
            <FormControl>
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
                ariaLabel={t("manage.encode_batch.audio_mode")}
              />
            </FormControl>
            <FormControl>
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
                ariaLabel={t("manage.encode_batch.subtitle_mode")}
              />
            </FormControl>
          </Box>

          <Box
            mt="12px"
            css={{
              "& .hope-checkbox": {
                width: "100%",
                minHeight: "36px",
                padding: "0 12px",
                gap: "8px",
                border: "1px solid var(--eb-border-soft)",
                borderRadius: "8px",
                backgroundColor: "var(--eb-input)",
                boxSizing: "border-box",
              },
            }}
          >
            <Checkbox
              checked={deleteSource()}
              onChange={(e) => setDeleteSource(e.currentTarget.checked)}
            >
              {t("manage.encode_batch.delete_source")}
            </Checkbox>
          </Box>

          <Show when={codec() === "av1" && !gpuAvailable()}>
            <HStack
              mt="12px"
              spacing="8px"
              alignItems="flex-start"
              px="12px"
              py="8px"
              rounded="8px"
              borderWidth="1px"
              borderColor={p().amberBorder}
              bgColor={p().amberBg}
              color={p().amberText}
            >
              <Text fontSize="11px" color="inherit" lineHeight="1.6">
                {t("manage.encode_batch.gpu_unavailable_hint", {
                  reason: capabilities()?.av1_nvenc.reason ?? "",
                })}
              </Text>
            </HStack>
          </Show>
        </VStack>
      </Box>
    </Box>
  )
}

export default EncodeBatch

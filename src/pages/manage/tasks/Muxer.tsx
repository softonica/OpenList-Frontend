import {
  Box,
  Button,
  Checkbox,
  FormControl,
  FormLabel,
  HStack,
  Input,
  Text,
  VStack,
} from "@hope-ui/solid"
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  onCleanup,
  onMount,
  Show,
  untrack,
} from "solid-js"
import { createStore, produce } from "solid-js/store"
import { FolderPicker, MediaFilePicker, SelectWrapper } from "~/components"
import { useManageTitle, useRouter, useT } from "~/hooks"
import type {
  MediaBatchJobResult,
  MediaBatchMuxRequest,
  MediaBatchSubmitData,
  MediaBatchValidateResponse,
  MediaCapabilities,
  MediaManualMuxRequest,
  MediaManualValidationResponse,
  MediaProbeResponse,
  MediaScanResponse,
  MediaStreamInfo,
  MediaSubmitResponse,
} from "~/types/media"
import { getFileSize, notify, standardizePath } from "~/utils"
import { formatClock } from "~/utils/mediaFormat"
import {
  getMediaCapabilities,
  probeMedia,
  scanMuxFolder,
  submitBatchMux,
  submitManualMux,
  validateBatchMux,
  validateManualMux,
} from "~/utils/request_media"
import MediaTrackTimeline, {
  type MediaTimelineTrack,
} from "./MediaTrackTimeline"
import {
  statusBorderColor,
  TaskCard,
  TaskPage,
  TaskPill,
  TaskSectionTitle,
  useTaskPalette,
} from "./taskUi"
import type { BadgeTone } from "./taskUi"

type TrackKind = "video" | "audio" | "subtitle"

interface VideoDraft {
  id: string
  sourcePath: string
  streamIndex: number
  probe?: MediaProbeResponse
  loading: boolean
  error?: string
  trimStartSec: number | null
  trimEndSec: number | null
  mode: "copy" | "reencode"
  quality: "high" | "balanced" | "small"
  language: string
  title: string
}

interface AudioDraft {
  id: string
  sourcePath: string
  streamIndex: number
  probe?: MediaProbeResponse
  loading: boolean
  error?: string
  trimStartSec: number | null
  trimEndSec: number | null
  mode: "copy" | "reencode"
  codec: "aac" | "vorbis"
  bitrateKbps: number
  language: string
  title: string
  isDefault: boolean
}

interface SubtitleDraft {
  id: string
  sourcePath: string
  streamIndex: number
  probe?: MediaProbeResponse
  loading: boolean
  error?: string
  trimStartSec: number | null
  trimEndSec: number | null
  delayMs: number
  language: string
  title: string
  isDefault: boolean
  forced: boolean
}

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

const formatRespError = (
  resp: { code: number; message: string; data: unknown },
  includeDetails = true,
): string => {
  const parts: string[] = []
  if (resp.message) parts.push(resp.message)
  const errorData = getErrorData(resp.data)
  if (errorData?.error_code) parts.push(errorData.error_code)
  if (includeDetails && errorData?.details !== undefined) {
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

const matchingStreams = (
  probe: MediaProbeResponse,
  kind: TrackKind,
): MediaStreamInfo[] => {
  const streams = probe.streams ?? []
  switch (kind) {
    case "video":
      return streams.filter(
        (stream) => stream.kind === "video" && !stream.attached_pic,
      )
    case "audio":
      return streams.filter((stream) => stream.kind === "audio")
    case "subtitle":
      return streams.filter(
        (stream) => stream.kind === "subtitle" && stream.extractable,
      )
  }
}

const streamOptionLabel = (stream: MediaStreamInfo): string => {
  const parts = [`#${stream.index}`, stream.codec]
  if (stream.codec_long) parts.push(stream.codec_long)
  if (stream.language) parts.push(stream.language)
  if (stream.duration_sec !== undefined) {
    parts.push(formatClock(stream.duration_sec))
  }
  return parts.join(" · ")
}

const parseNullableNumber = (raw: string): number | null => {
  const value = raw.trim()
  if (!value) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

type NumericParse =
  { kind: "empty" } | { kind: "invalid" } | { kind: "number"; value: number }

const parseNumericText = (raw: string): NumericParse => {
  const value = raw.trim()
  if (!value) return { kind: "empty" }
  const parsed = Number(value)
  return Number.isFinite(parsed)
    ? { kind: "number", value: parsed }
    : { kind: "invalid" }
}

interface NumericInputProps {
  id: string
  value: number | null
  onValue: (value: number | null) => void
  // When set, an empty field is considered in sync with this value (used by
  // the subtitle delay, where empty means 0) so clearing the field does not
  // immediately rewrite it to "0" under the caret.
  emptyAsValue?: number
}

// Numeric input that keeps the user's in-progress text locally and only
// commits parseable values, so intermediate states like "1.", "-", or ""
// stay editable instead of being rewritten by the controlled value. Rendered
// as a text input with a decimal keyboard so "-" and trailing "." remain
// typeable (type="number" would sanitize them away). External value changes
// (e.g. common trim apply/clear) sync into the text only while the field is
// not focused; on blur the text is committed and normalized.
const NumericInput = (props: NumericInputProps) => {
  const [text, setText] = createSignal(
    untrack(() => (props.value === null ? "" : String(props.value))),
  )
  const [focused, setFocused] = createSignal(false)
  createEffect(
    on(
      () => props.value,
      (value) => {
        if (focused()) return
        const parsed = parseNumericText(text())
        if (parsed.kind === "number" && parsed.value === value) return
        if (
          parsed.kind === "empty" &&
          (value === null || value === props.emptyAsValue)
        ) {
          return
        }
        setText(value === null ? "" : String(value))
      },
    ),
  )
  const canonicalText = (value: number | null) =>
    value === null
      ? props.emptyAsValue !== undefined
        ? String(props.emptyAsValue)
        : ""
      : String(value)
  return (
    <Input
      id={props.id}
      type="text"
      inputMode="decimal"
      value={text()}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        setFocused(false)
        const parsed = parseNumericText(e.currentTarget.value)
        if (parsed.kind === "number") props.onValue(parsed.value)
        else if (parsed.kind === "empty") props.onValue(null)
        setText(canonicalText(untrack(() => props.value)))
      }}
      onInput={(e) => {
        const raw = e.currentTarget.value
        setText(raw)
        const parsed = parseNumericText(raw)
        if (parsed.kind === "number") props.onValue(parsed.value)
        else if (parsed.kind === "empty") props.onValue(null)
      }}
    />
  )
}

const Muxer = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.muxer")
  const { to } = useRouter()
  const p = useTaskPalette()

  const [capabilities, setCapabilities] =
    createSignal<MediaCapabilities | null>(null)
  const [capsLoadError, setCapsLoadError] = createSignal<string>()
  const capOk = () =>
    capabilities()?.enabled === true && capabilities()?.available === true

  const [tab, setTab] = createSignal<"manual" | "batch">("manual")

  // --- Manual state ---
  // Drafts live in Solid stores and are mutated in place via `produce`, so
  // each draft keeps a stable identity across field edits. That keeps the
  // <For> editor rows (keyed by reference) mounted while typing instead of
  // disposing/recreating the row DOM (and its focused <Input>) per keystroke.
  const [videoState, setVideoState] = createStore<{ draft: VideoDraft | null }>(
    { draft: null },
  )
  const videoDraft = () => videoState.draft
  const [audiosStore, setAudios] = createStore<AudioDraft[]>([])
  const audios = () => audiosStore
  const [subtitlesStore, setSubtitles] = createStore<SubtitleDraft[]>([])
  const subtitles = () => subtitlesStore

  const [videoPickerOpen, setVideoPickerOpen] = createSignal(false)
  const [audioPickerOpen, setAudioPickerOpen] = createSignal(false)
  const [subtitlePickerOpen, setSubtitlePickerOpen] = createSignal(false)

  const [container, setContainer] = createSignal("mkv")
  const [dstDir, setDstDir] = createSignal("")
  const [dstName, setDstName] = createSignal("")
  const [dstNameEdited, setDstNameEdited] = createSignal(false)
  const [overwrite, setOverwrite] = createSignal(false)
  const [deleteSource, setDeleteSource] = createSignal(false)

  const [commonTrimStart, setCommonTrimStart] = createSignal("")
  const [commonTrimEnd, setCommonTrimEnd] = createSignal("")

  const [validation, setValidation] =
    createSignal<MediaManualValidationResponse | null>(null)
  const [validationError, setValidationError] = createSignal<string>()
  const [validating, setValidating] = createSignal(false)
  const [submitting, setSubmitting] = createSignal(false)
  const [submitError, setSubmitError] = createSignal<string>()
  const [submittedJob, setSubmittedJob] =
    createSignal<MediaSubmitResponse | null>(null)

  // --- Batch state ---
  const [batchSrcDir, setBatchSrcDir] = createSignal("")
  const [batchDstDir, setBatchDstDir] = createSignal("")
  const [scanResp, setScanResp] = createSignal<MediaScanResponse | null>(null)
  const [scanning, setScanning] = createSignal(false)
  const [scanError, setScanError] = createSignal<string>()
  const [selectedBases, setSelectedBases] = createSignal<string[]>([])
  const [batchOverwrite, setBatchOverwrite] = createSignal(false)
  const [batchDeleteSource, setBatchDeleteSource] = createSignal(false)
  const [batchValidation, setBatchValidation] =
    createSignal<MediaBatchValidateResponse | null>(null)
  const [batchValidationError, setBatchValidationError] = createSignal<string>()
  const [validatingBatch, setValidatingBatch] = createSignal(false)
  const [submittingBatch, setSubmittingBatch] = createSignal(false)
  const [batchResult, setBatchResult] =
    createSignal<MediaBatchSubmitData | null>(null)
  const [batchSubmitError, setBatchSubmitError] = createSignal<string>()
  const [batchErrorResults, setBatchErrorResults] = createSignal<
    MediaBatchJobResult[] | undefined
  >(undefined)

  let draftSeq = 0
  const nextId = (kind: TrackKind) => `${kind}-${++draftSeq}`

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

  // --- Draft patch helpers (in-place store mutations; identity-stable) ---
  const patchVideo = (patch: Partial<VideoDraft>) =>
    setVideoState(
      produce((state) => {
        if (state.draft) Object.assign(state.draft, patch)
      }),
    )
  const patchAudio = (id: string, patch: Partial<AudioDraft>) =>
    setAudios(
      produce((drafts) => {
        const draft = drafts.find((candidate) => candidate.id === id)
        if (draft) Object.assign(draft, patch)
      }),
    )
  const patchSubtitle = (id: string, patch: Partial<SubtitleDraft>) =>
    setSubtitles(
      produce((drafts) => {
        const draft = drafts.find((candidate) => candidate.id === id)
        if (draft) Object.assign(draft, patch)
      }),
    )

  const moveDraft = <T extends { id: string }>(
    list: T[],
    id: string,
    dir: -1 | 1,
  ) => {
    const index = list.findIndex((item) => item.id === id)
    const target = index + dir
    if (index < 0 || target < 0 || target >= list.length) return
    const [moved] = list.splice(index, 1)
    list.splice(target, 0, moved)
  }

  const moveAudio = (id: string, dir: -1 | 1) =>
    setAudios(produce((drafts) => moveDraft(drafts, id, dir)))
  const moveSubtitle = (id: string, dir: -1 | 1) =>
    setSubtitles(produce((drafts) => moveDraft(drafts, id, dir)))
  const removeAudio = (id: string) =>
    setAudios(
      produce((drafts) => {
        const index = drafts.findIndex((draft) => draft.id === id)
        if (index >= 0) drafts.splice(index, 1)
      }),
    )
  const removeSubtitle = (id: string) =>
    setSubtitles(
      produce((drafts) => {
        const index = drafts.findIndex((draft) => draft.id === id)
        if (index >= 0) drafts.splice(index, 1)
      }),
    )

  const loadTrackProbe = async (kind: TrackKind, id: string, path: string) => {
    const patch = (next: Partial<VideoDraft & AudioDraft & SubtitleDraft>) => {
      if (kind === "video") patchVideo(next)
      else if (kind === "audio") patchAudio(id, next)
      else patchSubtitle(id, next)
    }
    patch({ loading: true, error: undefined })
    try {
      const resp = await probeMedia(path)
      if (resp.code !== 200 && resp.code !== 202) {
        patch({ loading: false, error: formatRespError(resp) })
        return
      }
      const probe = resp.data
      const streams = matchingStreams(probe, kind)
      const first = streams[0]
      const streamIndex = first?.index ?? 0
      const error =
        streams.length === 0
          ? t("manage.muxer.manual.no_matching_stream")
          : undefined
      if (kind === "video") {
        setVideoState(
          produce((state) => {
            if (state.draft && state.draft.id === id) {
              state.draft.probe = probe
              state.draft.loading = false
              state.draft.error = error
              state.draft.streamIndex = streamIndex
              state.draft.language =
                state.draft.language || first?.language || ""
            }
          }),
        )
      } else if (kind === "audio") {
        setAudios(
          produce((drafts) => {
            const draft = drafts.find((candidate) => candidate.id === id)
            if (draft) {
              draft.probe = probe
              draft.loading = false
              draft.error = error
              draft.streamIndex = streamIndex
              draft.language = draft.language || first?.language || ""
            }
          }),
        )
      } else {
        setSubtitles(
          produce((drafts) => {
            const draft = drafts.find((candidate) => candidate.id === id)
            if (draft) {
              draft.probe = probe
              draft.loading = false
              draft.error = error
              draft.streamIndex = streamIndex
              draft.language = draft.language || first?.language || ""
            }
          }),
        )
      }
    } catch (e) {
      patch({
        loading: false,
        error: e instanceof Error ? e.message : String(e),
      })
    }
  }

  const onVideoSelected = (paths: string[]) => {
    const path = paths[0]
    if (!path) return
    const draft: VideoDraft = {
      id: nextId("video"),
      sourcePath: path,
      streamIndex: 0,
      loading: true,
      trimStartSec: null,
      trimEndSec: null,
      mode: "copy",
      quality: "balanced",
      language: "",
      title: "",
    }
    setVideoState(
      produce((state) => {
        state.draft = draft
      }),
    )
    void loadTrackProbe("video", draft.id, path)
  }

  const onAudiosSelected = (paths: string[]) => {
    const drafts: AudioDraft[] = paths.map((path) => ({
      id: nextId("audio"),
      sourcePath: path,
      streamIndex: 0,
      loading: true,
      trimStartSec: null,
      trimEndSec: null,
      mode: "copy",
      codec: "aac",
      bitrateKbps: 192,
      language: "",
      title: "",
      isDefault: false,
    }))
    if (drafts.length === 0) return
    setAudios(
      produce((list) => {
        list.push(...drafts)
      }),
    )
    drafts.forEach(
      (draft) => void loadTrackProbe("audio", draft.id, draft.sourcePath),
    )
  }

  const onSubtitlesSelected = (paths: string[]) => {
    const drafts: SubtitleDraft[] = paths.map((path) => ({
      id: nextId("subtitle"),
      sourcePath: path,
      streamIndex: 0,
      loading: true,
      trimStartSec: null,
      trimEndSec: null,
      delayMs: 0,
      language: "",
      title: "",
      isDefault: false,
      forced: false,
    }))
    if (drafts.length === 0) return
    setSubtitles(
      produce((list) => {
        list.push(...drafts)
      }),
    )
    drafts.forEach(
      (draft) => void loadTrackProbe("subtitle", draft.id, draft.sourcePath),
    )
  }

  const setAllTrims = (start: number | null, end: number | null) => {
    setVideoState(
      produce((state) => {
        if (state.draft) {
          state.draft.trimStartSec = start
          state.draft.trimEndSec = end
        }
      }),
    )
    setAudios(
      produce((drafts) => {
        drafts.forEach((draft) => {
          draft.trimStartSec = start
          draft.trimEndSec = end
        })
      }),
    )
    setSubtitles(
      produce((drafts) => {
        drafts.forEach((draft) => {
          draft.trimStartSec = start
          draft.trimEndSec = end
        })
      }),
    )
  }

  const applyCommonTrim = () =>
    setAllTrims(
      parseNullableNumber(commonTrimStart()),
      parseNullableNumber(commonTrimEnd()),
    )

  const clearCommonTrim = () => {
    setCommonTrimStart("")
    setCommonTrimEnd("")
    setAllTrims(null, null)
  }

  const suggestedDstName = createMemo(() => {
    const source = videoDraft()?.sourcePath ?? audios()[0]?.sourcePath
    if (!source) return ""
    return `${stemOfPath(source)}.${container()}`
  })

  createEffect(
    on(suggestedDstName, (name) => {
      if (name && !dstNameEdited()) {
        setDstName(name)
      }
    }),
  )

  const buildManualRequest = (): MediaManualMuxRequest => {
    const video = videoDraft()
    return {
      video: video
        ? {
            source_path: video.sourcePath,
            stream_index: video.streamIndex,
            trim_start_sec: video.trimStartSec,
            trim_end_sec: video.trimEndSec,
            mode: video.mode,
            quality: video.mode === "reencode" ? video.quality : "",
            language: video.language.trim(),
            title: video.title.trim(),
          }
        : null,
      audios: audios().map((draft) => ({
        source_path: draft.sourcePath,
        stream_index: draft.streamIndex,
        trim_start_sec: draft.trimStartSec,
        trim_end_sec: draft.trimEndSec,
        mode: draft.mode,
        codec: draft.mode === "reencode" ? draft.codec : undefined,
        bitrate_kbps: draft.mode === "reencode" ? draft.bitrateKbps : undefined,
        language: draft.language.trim(),
        title: draft.title.trim(),
        default: draft.isDefault,
      })),
      subtitles: subtitles().map((draft) => ({
        source_path: draft.sourcePath,
        stream_index: draft.streamIndex,
        trim_start_sec: draft.trimStartSec,
        trim_end_sec: draft.trimEndSec,
        delay_ms: draft.delayMs,
        language: draft.language.trim(),
        title: draft.title.trim(),
        default: draft.isDefault,
        forced: draft.forced,
      })),
      container: container(),
      dst_dir: dstDir().trim(),
      dst_name: dstName().trim() || suggestedDstName() || undefined,
      overwrite: overwrite(),
      delete_source: deleteSource(),
    }
  }

  const manualTracksReady = () => {
    const video = videoDraft()
    if (video && (video.loading || video.error || !video.probe)) return false
    if (audios().length === 0) return false
    if (
      audios().some((draft) => draft.loading || draft.error || !draft.probe)
    ) {
      return false
    }
    if (
      subtitles().some((draft) => draft.loading || draft.error || !draft.probe)
    ) {
      return false
    }
    return true
  }

  // Debounced validation preview: re-runs whenever the serialized request
  // changes, waits 400ms of quiet, then asks the server to validate.
  let validationSeq = 0
  let validationTimer: ReturnType<typeof setTimeout> | undefined
  createEffect(
    on(
      () => JSON.stringify(buildManualRequest()),
      (serialized) => {
        if (validationTimer !== undefined) {
          clearTimeout(validationTimer)
          validationTimer = undefined
        }
        const req = JSON.parse(serialized) as MediaManualMuxRequest
        if (!req.dst_dir || audios().length === 0 || !manualTracksReady()) {
          setValidation(null)
          setValidationError(undefined)
          setValidating(false)
          return
        }
        setValidating(true)
        const seq = ++validationSeq
        validationTimer = setTimeout(async () => {
          try {
            const resp = await validateManualMux(req)
            if (seq !== validationSeq) return
            if (resp.code === 200 || resp.code === 202) {
              setValidation(resp.data)
              setValidationError(undefined)
            } else {
              setValidation(null)
              setValidationError(formatRespError(resp))
            }
          } catch (e) {
            if (seq !== validationSeq) return
            setValidation(null)
            setValidationError(e instanceof Error ? e.message : String(e))
          } finally {
            if (seq === validationSeq) {
              setValidating(false)
            }
          }
        }, 400)
      },
    ),
  )
  onCleanup(() => {
    if (validationTimer !== undefined) clearTimeout(validationTimer)
  })

  const canSubmitManual = () =>
    capOk() &&
    dstDir().trim() !== "" &&
    manualTracksReady() &&
    validation()?.valid === true &&
    !validating() &&
    !submitting()

  const submitManual = async () => {
    if (!canSubmitManual()) return
    setSubmitting(true)
    setSubmitError(undefined)
    setSubmittedJob(null)
    try {
      const resp = await submitManualMux(buildManualRequest())
      if (resp.code === 200 || resp.code === 202) {
        setSubmittedJob(resp.data)
        notify.success(
          t("manage.muxer.submit_success", { jobId: resp.data.job.id }),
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

  const timelineTracks = createMemo<MediaTimelineTrack[]>(() => {
    const tracks: MediaTimelineTrack[] = []
    const pushDraft = (
      draft: VideoDraft | AudioDraft | SubtitleDraft,
      kind: TrackKind,
    ) => {
      if (!draft.probe) return
      const stream = (draft.probe.streams ?? []).find(
        (candidate) => candidate.index === draft.streamIndex,
      )
      tracks.push({
        id: draft.id,
        kind,
        label: `${baseDisplayName(draft.sourcePath)} #${draft.streamIndex}`,
        durationSec: stream?.duration_sec ?? draft.probe.duration_sec ?? 0,
        trimStartSec: draft.trimStartSec,
        trimEndSec: draft.trimEndSec,
        delayMs: kind === "subtitle" ? (draft as SubtitleDraft).delayMs : 0,
      })
    }
    const video = videoDraft()
    if (video) pushDraft(video, "video")
    audios().forEach((draft) => pushDraft(draft, "audio"))
    subtitles().forEach((draft) => pushDraft(draft, "subtitle"))
    return tracks
  })

  const timelineTotal = createMemo(() =>
    timelineTracks().reduce(
      (max, track) => Math.max(max, track.durationSec),
      0,
    ),
  )

  // --- Batch ---
  const batchSameDir = () =>
    batchSrcDir().trim() !== "" &&
    batchDstDir().trim() !== "" &&
    standardizePath(batchSrcDir()) === standardizePath(batchDstDir())

  const onBatchSrcChange = (value: string) => {
    setBatchSrcDir(value)
    setScanResp(null)
    setScanError(undefined)
    setSelectedBases([])
    setBatchValidation(null)
    setBatchValidationError(undefined)
    setBatchResult(null)
    setBatchErrorResults(undefined)
  }

  const onBatchDstChange = (value: string) => {
    setBatchDstDir(value)
    setBatchValidation(null)
    setBatchValidationError(undefined)
    setBatchResult(null)
    setBatchErrorResults(undefined)
    setBatchSubmitError(undefined)
  }

  const maxBatchGroups = () => {
    const limit = capabilities()?.limits?.max_batch_groups
    return typeof limit === "number" && Number.isFinite(limit) && limit > 0
      ? Math.floor(limit)
      : 200
  }

  const cappedBases = (bases: string[]) => bases.slice(0, maxBatchGroups())

  const nonBlockedBases = (resp: MediaScanResponse) =>
    resp.groups.filter((group) => !group.blocked).map((group) => group.base)

  const scanBatch = async () => {
    const srcDir = batchSrcDir().trim()
    if (!srcDir || scanning()) return
    setScanning(true)
    setScanError(undefined)
    setBatchResult(null)
    setBatchErrorResults(undefined)
    setBatchSubmitError(undefined)
    setBatchValidation(null)
    setBatchValidationError(undefined)
    try {
      const resp = await scanMuxFolder(srcDir)
      if (resp.code === 200 || resp.code === 202) {
        setScanResp(resp.data)
        setSelectedBases(cappedBases(nonBlockedBases(resp.data)))
      } else {
        setScanResp(null)
        const message = formatRespError(resp)
        setScanError(message)
        notify.error(message)
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setScanResp(null)
      setScanError(message)
      notify.error(message)
    } finally {
      setScanning(false)
    }
  }

  const toggleBase = (base: string, checked: boolean) =>
    setSelectedBases((prev) => {
      if (!checked) {
        return prev.filter((candidate) => candidate !== base)
      }
      if (prev.includes(base) || prev.length >= maxBatchGroups()) {
        return prev
      }
      return [...prev, base]
    })

  const selectAllBases = () => {
    const resp = scanResp()
    if (!resp) return
    setSelectedBases(cappedBases(nonBlockedBases(resp)))
  }

  const clearSelectedBases = () => setSelectedBases([])

  const buildBatchRequest = (): MediaBatchMuxRequest => ({
    src_dir: batchSrcDir().trim(),
    dst_dir: batchDstDir().trim(),
    bases: cappedBases([...selectedBases()]),
    overwrite: batchOverwrite(),
    delete_source: batchDeleteSource(),
  })

  const canValidateBatch = () =>
    batchDstDir().trim() !== "" &&
    selectedBases().length > 0 &&
    selectedBases().length <= maxBatchGroups() &&
    !batchSameDir() &&
    !validatingBatch() &&
    !submittingBatch()

  const canSubmitBatch = () =>
    batchDstDir().trim() !== "" &&
    selectedBases().length > 0 &&
    selectedBases().length <= maxBatchGroups() &&
    !batchSameDir() &&
    !validatingBatch() &&
    !submittingBatch()

  const validateBatch = async () => {
    if (!canValidateBatch()) return
    setValidatingBatch(true)
    setBatchValidationError(undefined)
    try {
      const resp = await validateBatchMux(buildBatchRequest())
      if (resp.code === 200 || resp.code === 202) {
        setBatchValidation(resp.data)
      } else {
        setBatchValidation(null)
        const message = formatRespError(resp)
        setBatchValidationError(message)
        notify.error(message)
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setBatchValidation(null)
      setBatchValidationError(message)
      notify.error(message)
    } finally {
      setValidatingBatch(false)
    }
  }

  const extractBatchErrorResults = (data: unknown) => {
    const errorData = getErrorData(data)
    const details = errorData?.details
    if (Array.isArray(details)) {
      return details as MediaBatchJobResult[]
    }
    if (details && typeof details === "object") {
      const results = (details as { results?: unknown }).results
      if (Array.isArray(results)) return results as MediaBatchJobResult[]
    }
    return undefined
  }

  const submitBatch = async () => {
    if (!canSubmitBatch()) return
    setSubmittingBatch(true)
    setBatchSubmitError(undefined)
    setBatchResult(null)
    setBatchErrorResults(undefined)
    try {
      const resp = await submitBatchMux(buildBatchRequest())
      if (resp.code === 200 || resp.code === 202) {
        setBatchResult(resp.data)
        notify.success(
          t("manage.muxer.batch.submit_success_summary", {
            queued: resp.data.summary.queued,
            deduplicated: resp.data.summary.deduplicated,
            rejected: resp.data.summary.rejected,
          }),
        )
      } else {
        const message = formatRespError(resp, false)
        setBatchSubmitError(message)
        setBatchErrorResults(extractBatchErrorResults(resp.data))
        notify.error(message)
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setBatchSubmitError(message)
      notify.error(message)
    } finally {
      setSubmittingBatch(false)
    }
  }

  const batchResultBadge = (status: string) => {
    switch (status) {
      case "queued":
        return t("manage.muxer.batch.result_queued")
      case "deduplicated":
        return t("manage.muxer.batch.result_deduplicated")
      case "rejected":
        return t("manage.muxer.batch.result_rejected")
      default:
        return status
    }
  }

  const batchStatusColor = (
    status: string,
  ): "success" | "info" | "danger" | "neutral" => {
    if (status === "queued") return "success"
    if (status === "deduplicated") return "info"
    if (status === "rejected") return "danger"
    return "neutral"
  }

  // Row sub-editors are real components rendered as static JSX
  // (`<TrimFields ... />`), never helper function calls inside reactive
  // child expressions. A helper call returns brand-new JSX whenever the
  // enclosing insert effect re-runs (e.g. NumericInput reading props.value
  // during creation subscribed it to the trim fields), which disposed the
  // old subtree — focused input included — on every keystroke. Component
  // instances are created once per stable store row and update in place
  // through their reactive props.
  type AnyDraft = VideoDraft | AudioDraft | SubtitleDraft

  const StreamSelect = (props: {
    draft: AnyDraft
    kind: TrackKind
    onPick: (streamIndex: number) => void
  }) => {
    const streams = () =>
      props.draft.probe ? matchingStreams(props.draft.probe, props.kind) : []
    return (
      <Show when={streams().length > 1}>
        <FormControl w={{ "@initial": "$full", "@sm": "16rem" }}>
          <FormLabel for={`muxer-${props.draft.id}-stream`}>
            {t("manage.muxer.manual.stream_label")}
          </FormLabel>
          <SelectWrapper
            ariaLabel={t("manage.muxer.manual.stream_label")}
            value={props.draft.streamIndex}
            onChange={props.onPick}
            options={streams().map((stream) => ({
              value: stream.index,
              label: streamOptionLabel(stream),
            }))}
          />
        </FormControl>
      </Show>
    )
  }

  const DraftStatus = (props: { draft: AnyDraft }) => (
    <>
      <Show when={props.draft.loading}>
        <Text fontSize="12px" color="var(--eb-muted)">
          {t("manage.muxer.manual.probing")}
        </Text>
      </Show>
      <Show when={props.draft.error}>
        <Text fontSize="12px" color="var(--eb-rose-text)" role="alert">
          {props.draft.error}
        </Text>
      </Show>
    </>
  )

  const TrimFields = (props: {
    draft: AnyDraft
    onPatch: (patch: {
      trimStartSec?: number | null
      trimEndSec?: number | null
    }) => void
  }) => (
    <HStack spacing="$3" flexWrap="wrap" alignItems="flex-end">
      <FormControl w={{ "@initial": "$full", "@sm": "9rem" }}>
        <FormLabel for={`muxer-${props.draft.id}-trim-start`}>
          {t("manage.muxer.trim_start")}
        </FormLabel>
        <NumericInput
          id={`muxer-${props.draft.id}-trim-start`}
          value={props.draft.trimStartSec}
          onValue={(value) => props.onPatch({ trimStartSec: value })}
        />
      </FormControl>
      <FormControl w={{ "@initial": "$full", "@sm": "9rem" }}>
        <FormLabel for={`muxer-${props.draft.id}-trim-end`}>
          {t("manage.muxer.trim_end")}
        </FormLabel>
        <NumericInput
          id={`muxer-${props.draft.id}-trim-end`}
          value={props.draft.trimEndSec}
          onValue={(value) => props.onPatch({ trimEndSec: value })}
        />
      </FormControl>
    </HStack>
  )

  const MetadataFields = (props: {
    draft: AnyDraft
    onPatch: (patch: { language?: string; title?: string }) => void
  }) => (
    <HStack spacing="$3" flexWrap="wrap" alignItems="flex-end">
      <FormControl w={{ "@initial": "$full", "@sm": "9rem" }}>
        <FormLabel for={`muxer-${props.draft.id}-language`}>
          {t("manage.muxer.language")}
        </FormLabel>
        <Input
          id={`muxer-${props.draft.id}-language`}
          value={props.draft.language}
          onInput={(e) => props.onPatch({ language: e.currentTarget.value })}
        />
      </FormControl>
      <FormControl w={{ "@initial": "$full", "@sm": "14rem" }}>
        <FormLabel for={`muxer-${props.draft.id}-title`}>
          {t("manage.muxer.metadata_title")}
        </FormLabel>
        <Input
          id={`muxer-${props.draft.id}-title`}
          value={props.draft.title}
          onInput={(e) => props.onPatch({ title: e.currentTarget.value })}
        />
      </FormControl>
    </HStack>
  )

  const MoveButtons = (props: {
    onMove: (dir: -1 | 1) => void
    disabled: boolean
  }) => (
    <HStack spacing="$1">
      <Button
        size="xs"
        variant="outline"
        colorScheme="neutral"
        aria-label={t("manage.muxer.manual.move_up")}
        disabled={props.disabled}
        onClick={() => props.onMove(-1)}
      >
        ↑
      </Button>
      <Button
        size="xs"
        variant="outline"
        colorScheme="neutral"
        aria-label={t("manage.muxer.manual.move_down")}
        disabled={props.disabled}
        onClick={() => props.onMove(1)}
      >
        ↓
      </Button>
    </HStack>
  )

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
            {t("manage.muxer.load_capabilities_failed", {
              message: capsLoadError() ?? "",
            })}
          </Text>
        </HStack>
      </Show>

      <Show when={!capsLoadError() && !capabilities()}>
        <Text fontSize="12px" color={p().muted}>
          {t("manage.muxer.capabilities_loading")}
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
                {t("manage.muxer.capabilities_unavailable", {
                  reason: capabilities()?.reason ?? "",
                })}
              </Text>
            }
          >
            <Text fontSize="11px" color="inherit">
              {t("manage.muxer.capabilities_disabled")}
              <Show when={capabilities()?.reason}>
                {` ${capabilities()?.reason}`}
              </Show>
            </Text>
          </Show>
        </HStack>
      </Show>

      <Show when={capOk()}>
        <VStack w="$full" alignItems="stretch" spacing="$4">
          <HStack
            role="tablist"
            aria-label={t("manage.muxer.mode_tabs_label")}
            spacing="$2"
            flexWrap="wrap"
          >
            <Button
              role="tab"
              size="sm"
              aria-selected={tab() === "manual"}
              colorScheme={tab() === "manual" ? "accent" : "neutral"}
              variant={tab() === "manual" ? "solid" : "outline"}
              onClick={() => setTab("manual")}
            >
              {t("manage.muxer.tab_manual")}
            </Button>
            <Button
              role="tab"
              size="sm"
              aria-selected={tab() === "batch"}
              colorScheme={tab() === "batch" ? "accent" : "neutral"}
              variant={tab() === "batch" ? "solid" : "outline"}
              onClick={() => setTab("batch")}
            >
              {t("manage.muxer.tab_batch")}
            </Button>
          </HStack>

          <Show when={tab() === "manual"}>
            <TaskCard>
              {/* Video */}
              <VStack w="$full" alignItems="start" spacing="$2">
                <TaskSectionTitle label={t("manage.muxer.kind_video")} />
                <HStack spacing="$2" flexWrap="wrap">
                  <Button
                    size="sm"
                    colorScheme="accent"
                    onClick={() => setVideoPickerOpen(true)}
                  >
                    {t("manage.muxer.manual.choose_video")}
                  </Button>
                  <Show when={videoDraft()}>
                    <Button
                      size="sm"
                      colorScheme="danger"
                      variant="outline"
                      onClick={() =>
                        setVideoState(
                          produce((state) => {
                            state.draft = null
                          }),
                        )
                      }
                    >
                      {t("manage.muxer.manual.remove_video")}
                    </Button>
                  </Show>
                </HStack>
                <Show
                  when={videoDraft()}
                  fallback={
                    <Text fontSize="12px" color="var(--eb-muted)">
                      {t("manage.muxer.manual.no_video")}
                    </Text>
                  }
                >
                  {(draft) => (
                    <VStack w="$full" alignItems="start" spacing="$2">
                      <Text
                        fontSize="12px"
                        fontFamily="$mono"
                        css={{ wordBreak: "break-all" }}
                      >
                        {draft().sourcePath}
                      </Text>
                      <DraftStatus draft={draft()} />
                      <StreamSelect
                        draft={draft()}
                        kind="video"
                        onPick={(streamIndex) => patchVideo({ streamIndex })}
                      />
                      <HStack
                        spacing="$3"
                        flexWrap="wrap"
                        alignItems="flex-end"
                      >
                        <FormControl
                          w={{ "@initial": "$full", "@sm": "11rem" }}
                        >
                          <FormLabel for="muxer-video-mode">
                            {t("manage.muxer.video_mode")}
                          </FormLabel>
                          <SelectWrapper
                            ariaLabel={t("manage.muxer.video_mode")}
                            value={draft().mode}
                            onChange={(mode) =>
                              patchVideo({
                                mode: mode as VideoDraft["mode"],
                              })
                            }
                            options={[
                              {
                                value: "copy",
                                label: t("manage.muxer.mode_copy"),
                              },
                              {
                                value: "reencode",
                                label: t("manage.muxer.mode_reencode"),
                              },
                            ]}
                          />
                        </FormControl>
                        <Show when={draft().mode === "reencode"}>
                          <FormControl
                            w={{ "@initial": "$full", "@sm": "11rem" }}
                          >
                            <FormLabel for="muxer-video-quality">
                              {t("manage.muxer.video_quality")}
                            </FormLabel>
                            <SelectWrapper
                              ariaLabel={t("manage.muxer.video_quality")}
                              value={draft().quality}
                              onChange={(quality) =>
                                patchVideo({
                                  quality: quality as VideoDraft["quality"],
                                })
                              }
                              options={[
                                {
                                  value: "high",
                                  label: t("manage.muxer.quality_high"),
                                },
                                {
                                  value: "balanced",
                                  label: t("manage.muxer.quality_balanced"),
                                },
                                {
                                  value: "small",
                                  label: t("manage.muxer.quality_small"),
                                },
                              ]}
                            />
                          </FormControl>
                        </Show>
                      </HStack>
                      <TrimFields
                        draft={draft()}
                        onPatch={(patch) => patchVideo(patch)}
                      />
                      <MetadataFields
                        draft={draft()}
                        onPatch={(patch) => patchVideo(patch)}
                      />
                    </VStack>
                  )}
                </Show>
              </VStack>

              {/* Audio */}
              <VStack w="$full" alignItems="start" spacing="$2">
                <TaskSectionTitle label={t("manage.muxer.kind_audio")} />
                <Button
                  size="sm"
                  colorScheme="accent"
                  onClick={() => setAudioPickerOpen(true)}
                >
                  {t("manage.muxer.manual.choose_audio")}
                </Button>
                <Show
                  when={audios().length > 0}
                  fallback={
                    <Text fontSize="12px" color="var(--eb-muted)">
                      {t("manage.muxer.manual.no_audio")}
                    </Text>
                  }
                >
                  <VStack w="$full" alignItems="stretch" spacing="$3">
                    <For each={audios()}>
                      {(draft, index) => (
                        <Box
                          w="$full"
                          p="10px"
                          borderWidth="1px"
                          borderColor="var(--eb-card-border)"
                          rounded="8px"
                          bgColor="var(--eb-panel)"
                        >
                          <VStack w="$full" alignItems="start" spacing="$2">
                            <HStack
                              w="$full"
                              spacing="$2"
                              alignItems="center"
                              flexWrap="wrap"
                            >
                              <Text
                                flex="1"
                                minW="0"
                                fontSize="12px"
                                fontFamily="$mono"
                                css={{ wordBreak: "break-all" }}
                              >
                                {draft.sourcePath}
                              </Text>
                              <MoveButtons
                                onMove={(dir) => moveAudio(draft.id, dir)}
                                disabled={audios().length < 2}
                              />
                              <Button
                                size="xs"
                                colorScheme="danger"
                                variant="outline"
                                aria-label={t(
                                  "manage.muxer.manual.remove_track",
                                )}
                                onClick={() => removeAudio(draft.id)}
                              >
                                {t("manage.muxer.manual.remove_track")}
                              </Button>
                            </HStack>
                            <DraftStatus draft={draft} />
                            <StreamSelect
                              draft={draft}
                              kind="audio"
                              onPick={(streamIndex) =>
                                patchAudio(draft.id, { streamIndex })
                              }
                            />
                            <HStack
                              spacing="$3"
                              flexWrap="wrap"
                              alignItems="flex-end"
                            >
                              <FormControl
                                w={{ "@initial": "$full", "@sm": "11rem" }}
                              >
                                <FormLabel for={`muxer-${draft.id}-mode`}>
                                  {t("manage.muxer.audio_mode")}
                                </FormLabel>
                                <SelectWrapper
                                  ariaLabel={t("manage.muxer.audio_mode")}
                                  value={draft.mode}
                                  onChange={(mode) =>
                                    patchAudio(draft.id, {
                                      mode: mode as AudioDraft["mode"],
                                    })
                                  }
                                  options={[
                                    {
                                      value: "copy",
                                      label: t("manage.muxer.mode_copy"),
                                    },
                                    {
                                      value: "reencode",
                                      label: t("manage.muxer.mode_reencode"),
                                    },
                                  ]}
                                />
                              </FormControl>
                              <Show when={draft.mode === "reencode"}>
                                <FormControl
                                  w={{ "@initial": "$full", "@sm": "10rem" }}
                                >
                                  <FormLabel for={`muxer-${draft.id}-codec`}>
                                    {t("manage.muxer.audio_codec")}
                                  </FormLabel>
                                  <SelectWrapper
                                    ariaLabel={t("manage.muxer.audio_codec")}
                                    value={draft.codec}
                                    onChange={(codec) =>
                                      patchAudio(draft.id, {
                                        codec: codec as AudioDraft["codec"],
                                      })
                                    }
                                    options={[
                                      { value: "aac", label: "aac" },
                                      {
                                        value: "vorbis",
                                        label: "vorbis",
                                      },
                                    ]}
                                  />
                                </FormControl>
                                <FormControl
                                  w={{ "@initial": "$full", "@sm": "10rem" }}
                                >
                                  <FormLabel for={`muxer-${draft.id}-bitrate`}>
                                    {t("manage.muxer.audio_bitrate")}
                                  </FormLabel>
                                  <SelectWrapper
                                    ariaLabel={t("manage.muxer.audio_bitrate")}
                                    value={draft.bitrateKbps}
                                    onChange={(bitrate) =>
                                      patchAudio(draft.id, {
                                        bitrateKbps: bitrate,
                                      })
                                    }
                                    options={[320, 192, 128, 96].map(
                                      (value) => ({
                                        value,
                                        label: `${value} kbps`,
                                      }),
                                    )}
                                  />
                                </FormControl>
                              </Show>
                            </HStack>
                            <TrimFields
                              draft={draft}
                              onPatch={(patch) => patchAudio(draft.id, patch)}
                            />
                            <MetadataFields
                              draft={draft}
                              onPatch={(patch) => patchAudio(draft.id, patch)}
                            />
                            <Checkbox
                              checked={draft.isDefault}
                              onChange={(e) =>
                                patchAudio(draft.id, {
                                  isDefault: e.currentTarget.checked,
                                })
                              }
                            >
                              {t("manage.muxer.is_default")}
                            </Checkbox>
                            <Text fontSize="11px" color="var(--eb-subtle)">
                              {index() + 1}
                            </Text>
                          </VStack>
                        </Box>
                      )}
                    </For>
                  </VStack>
                </Show>
              </VStack>

              {/* Subtitles */}
              <VStack w="$full" alignItems="start" spacing="$2">
                <TaskSectionTitle label={t("manage.muxer.kind_subtitle")} />
                <Button
                  size="sm"
                  colorScheme="accent"
                  onClick={() => setSubtitlePickerOpen(true)}
                >
                  {t("manage.muxer.manual.choose_subtitle")}
                </Button>
                <Show
                  when={subtitles().length > 0}
                  fallback={
                    <Text fontSize="12px" color="var(--eb-muted)">
                      {t("manage.muxer.manual.no_subtitle")}
                    </Text>
                  }
                >
                  <VStack w="$full" alignItems="stretch" spacing="$3">
                    <For each={subtitles()}>
                      {(draft, index) => (
                        <Box
                          w="$full"
                          p="10px"
                          borderWidth="1px"
                          borderColor="var(--eb-card-border)"
                          rounded="8px"
                          bgColor="var(--eb-panel)"
                        >
                          <VStack w="$full" alignItems="start" spacing="$2">
                            <HStack
                              w="$full"
                              spacing="$2"
                              alignItems="center"
                              flexWrap="wrap"
                            >
                              <Text
                                flex="1"
                                minW="0"
                                fontSize="12px"
                                fontFamily="$mono"
                                css={{ wordBreak: "break-all" }}
                              >
                                {draft.sourcePath}
                              </Text>
                              <MoveButtons
                                onMove={(dir) => moveSubtitle(draft.id, dir)}
                                disabled={subtitles().length < 2}
                              />
                              <Button
                                size="xs"
                                colorScheme="danger"
                                variant="outline"
                                aria-label={t(
                                  "manage.muxer.manual.remove_track",
                                )}
                                onClick={() => removeSubtitle(draft.id)}
                              >
                                {t("manage.muxer.manual.remove_track")}
                              </Button>
                            </HStack>
                            <DraftStatus draft={draft} />
                            <StreamSelect
                              draft={draft}
                              kind="subtitle"
                              onPick={(streamIndex) =>
                                patchSubtitle(draft.id, { streamIndex })
                              }
                            />
                            <TrimFields
                              draft={draft}
                              onPatch={(patch) =>
                                patchSubtitle(draft.id, patch)
                              }
                            />
                            <FormControl
                              w={{ "@initial": "$full", "@sm": "10rem" }}
                            >
                              <FormLabel for={`muxer-${draft.id}-delay`}>
                                {t("manage.muxer.delay_ms")}
                              </FormLabel>
                              <NumericInput
                                id={`muxer-${draft.id}-delay`}
                                emptyAsValue={0}
                                value={draft.delayMs}
                                onValue={(value) =>
                                  patchSubtitle(draft.id, {
                                    delayMs: value ?? 0,
                                  })
                                }
                              />
                            </FormControl>
                            <MetadataFields
                              draft={draft}
                              onPatch={(patch) =>
                                patchSubtitle(draft.id, patch)
                              }
                            />
                            <HStack spacing="$3" flexWrap="wrap">
                              <Checkbox
                                checked={draft.isDefault}
                                onChange={(e) =>
                                  patchSubtitle(draft.id, {
                                    isDefault: e.currentTarget.checked,
                                  })
                                }
                              >
                                {t("manage.muxer.is_default")}
                              </Checkbox>
                              <Checkbox
                                checked={draft.forced}
                                onChange={(e) =>
                                  patchSubtitle(draft.id, {
                                    forced: e.currentTarget.checked,
                                  })
                                }
                              >
                                {t("manage.muxer.is_forced")}
                              </Checkbox>
                            </HStack>
                            <Text fontSize="11px" color="var(--eb-subtle)">
                              {index() + 1}
                            </Text>
                          </VStack>
                        </Box>
                      )}
                    </For>
                  </VStack>
                </Show>
              </VStack>

              {/* Common trim */}
              <VStack w="$full" alignItems="start" spacing="$2">
                <TaskSectionTitle label={t("manage.muxer.common_trim")} />
                <HStack spacing="$3" flexWrap="wrap" alignItems="flex-end">
                  <FormControl w={{ "@initial": "$full", "@sm": "10rem" }}>
                    <FormLabel for="muxer-common-trim-start">
                      {t("manage.muxer.common_trim_start")}
                    </FormLabel>
                    <Input
                      id="muxer-common-trim-start"
                      type="number"
                      min="0"
                      step="0.1"
                      value={commonTrimStart()}
                      onInput={(e) => setCommonTrimStart(e.currentTarget.value)}
                    />
                  </FormControl>
                  <FormControl w={{ "@initial": "$full", "@sm": "10rem" }}>
                    <FormLabel for="muxer-common-trim-end">
                      {t("manage.muxer.common_trim_end")}
                    </FormLabel>
                    <Input
                      id="muxer-common-trim-end"
                      type="number"
                      min="0"
                      step="0.1"
                      value={commonTrimEnd()}
                      onInput={(e) => setCommonTrimEnd(e.currentTarget.value)}
                    />
                  </FormControl>
                  <Button
                    size="sm"
                    colorScheme="accent"
                    onClick={applyCommonTrim}
                  >
                    {t("manage.muxer.common_trim_apply")}
                  </Button>
                  <Button
                    size="sm"
                    colorScheme="neutral"
                    variant="outline"
                    onClick={clearCommonTrim}
                  >
                    {t("manage.muxer.common_trim_clear")}
                  </Button>
                </HStack>
              </VStack>

              {/* Timeline */}
              <Show when={timelineTracks().length > 0}>
                <VStack w="$full" alignItems="start" spacing="$2">
                  <TaskSectionTitle label={t("manage.muxer.timeline")} />
                  <MediaTrackTimeline
                    tracks={timelineTracks()}
                    totalDurationSec={timelineTotal() || undefined}
                  />
                </VStack>
              </Show>

              {/* Output */}
              <VStack w="$full" alignItems="start" spacing="$3">
                <TaskSectionTitle label={t("manage.muxer.destination")} />
                <FormControl w={{ "@initial": "$full", "@sm": "14rem" }}>
                  <FormLabel for="muxer-container">
                    {t("manage.muxer.container")}
                  </FormLabel>
                  <SelectWrapper
                    ariaLabel={t("manage.muxer.container")}
                    value={container()}
                    onChange={setContainer}
                    options={[
                      { value: "mkv", label: "MKV" },
                      { value: "mp4", label: "MP4" },
                      { value: "webm", label: "WEBM" },
                    ]}
                  />
                </FormControl>
                <VStack w="$full" alignItems="start" spacing="$1">
                  <Text fontWeight="600" fontSize="12px">
                    {t("manage.muxer.destination")}
                  </Text>
                  <FolderPicker
                    id="muxer-destination"
                    value={dstDir()}
                    onChange={setDstDir}
                    placeholder={t("global.choose_or_input_path")}
                  />
                  <Show when={!dstDir().trim()}>
                    <Text fontSize="11px" color="var(--eb-amber-text)">
                      {t("manage.muxer.destination_required")}
                    </Text>
                  </Show>
                </VStack>
                <FormControl w={{ "@initial": "$full", "@sm": "24rem" }}>
                  <FormLabel for="muxer-dst-name">
                    {t("manage.muxer.dst_name")}
                  </FormLabel>
                  <Input
                    id="muxer-dst-name"
                    value={dstName()}
                    placeholder={suggestedDstName()}
                    onInput={(e) => {
                      setDstNameEdited(true)
                      setDstName(e.currentTarget.value)
                    }}
                  />
                  <Show when={suggestedDstName()}>
                    <Text fontSize="11px" color="var(--eb-muted)">
                      {t("manage.muxer.dst_name_suggestion", {
                        name: suggestedDstName(),
                      })}
                    </Text>
                  </Show>
                </FormControl>
                <HStack spacing="$4" flexWrap="wrap">
                  <Checkbox
                    checked={overwrite()}
                    onChange={(e) => setOverwrite(e.currentTarget.checked)}
                  >
                    {t("manage.muxer.overwrite")}
                  </Checkbox>
                  <Checkbox
                    checked={deleteSource()}
                    onChange={(e) => setDeleteSource(e.currentTarget.checked)}
                  >
                    {t("manage.muxer.delete_source")}
                  </Checkbox>
                </HStack>
              </VStack>

              {/* Validation preview */}
              <VStack w="$full" alignItems="start" spacing="$2">
                <TaskSectionTitle label={t("manage.muxer.validation_title")} />
                <Show when={validating()}>
                  <Text
                    fontSize="12px"
                    color="var(--eb-muted)"
                    aria-live="polite"
                  >
                    {t("manage.muxer.validating")}
                  </Text>
                </Show>
                <Show when={validationError()}>
                  <Text
                    fontSize="12px"
                    color="var(--eb-rose-text)"
                    role="alert"
                  >
                    {validationError()}
                  </Text>
                </Show>
                <Show when={validation()}>
                  {(result) => (
                    <VStack w="$full" alignItems="start" spacing="$1">
                      <HStack spacing="$2" flexWrap="wrap">
                        <Show
                          when={result().valid}
                          fallback={
                            <TaskPill
                              label={t("manage.muxer.validation_invalid")}
                              tone="rose"
                              palette={p()}
                              dot
                            />
                          }
                        >
                          <TaskPill
                            label={t("manage.muxer.validation_valid")}
                            tone="emerald"
                            palette={p()}
                            dot
                          />
                        </Show>
                        <Show when={result().generated_video_track}>
                          <TaskPill
                            label={t("manage.muxer.generated_video")}
                            tone="amber"
                            palette={p()}
                          />
                        </Show>
                        <Show when={result().output?.conflict}>
                          <TaskPill
                            label={t("manage.muxer.output_conflict")}
                            tone="amber"
                            palette={p()}
                          />
                        </Show>
                      </HStack>
                      <Show when={result().output}>
                        {(output) => (
                          <VStack alignItems="start" spacing="$1">
                            <Text
                              fontSize="12px"
                              fontFamily="$mono"
                              css={{ wordBreak: "break-all" }}
                            >
                              {t("manage.muxer.output_preview", {
                                path: output().path,
                              })}
                            </Text>
                            <For each={output().streams}>
                              {(stream) => (
                                <Text
                                  fontSize="11px"
                                  color="var(--eb-muted)"
                                  fontFamily="$mono"
                                  css={{ wordBreak: "break-all" }}
                                >
                                  {[
                                    stream.kind,
                                    stream.codec,
                                    stream.mode,
                                    stream.language,
                                    stream.source_path,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </Text>
                              )}
                            </For>
                          </VStack>
                        )}
                      </Show>
                      <For each={result().errors}>
                        {(issue) => (
                          <Text
                            fontSize="12px"
                            color="var(--eb-rose-text)"
                            role="alert"
                          >
                            {[issue.field, issue.code, issue.message]
                              .filter(Boolean)
                              .join(": ")}
                          </Text>
                        )}
                      </For>
                      <For each={result().warnings}>
                        {(warning) => (
                          <Text fontSize="12px" color="var(--eb-amber-text)">
                            {[warning.code, warning.message]
                              .filter(Boolean)
                              .join(": ")}
                          </Text>
                        )}
                      </For>
                    </VStack>
                  )}
                </Show>
              </VStack>

              {/* Submit */}
              <Show when={submitError()}>
                <Text fontSize="12px" color="var(--eb-rose-text)" role="alert">
                  {submitError()}
                </Text>
              </Show>
              <Button
                size="sm"
                colorScheme="accent"
                loading={submitting()}
                disabled={!canSubmitManual()}
                onClick={() => void submitManual()}
              >
                {submitting()
                  ? t("manage.muxer.submitting")
                  : t("manage.muxer.submit")}
              </Button>
              <Show when={submittedJob()}>
                {(submitted) => (
                  <VStack w="$full" alignItems="start" spacing="$2">
                    <HStack spacing="$2" flexWrap="wrap" alignItems="center">
                      <Text fontSize="12px" fontWeight="600">
                        {t("manage.muxer.submitted_job", {
                          jobId: submitted().job.id,
                        })}
                      </Text>
                      <Show when={submitted().deduplicated}>
                        <TaskPill
                          label={t("manage.muxer.submitted_deduplicated")}
                          tone="sky"
                          palette={p()}
                        />
                      </Show>
                    </HStack>
                    <Button
                      size="sm"
                      colorScheme="accent"
                      variant="outline"
                      onClick={() => to("/@manage/tasks/muxer-tasks")}
                    >
                      {t("manage.muxer.view_muxer_tasks")}
                    </Button>
                  </VStack>
                )}
              </Show>
            </TaskCard>
          </Show>

          <Show when={tab() === "batch"}>
            <TaskCard>
              <VStack w="$full" alignItems="start" spacing="$2">
                <Text fontWeight="600">
                  {t("manage.muxer.batch.source_folder")}
                </Text>
                <FolderPicker
                  id="muxer-batch-source"
                  value={batchSrcDir()}
                  onChange={onBatchSrcChange}
                  placeholder={t("global.choose_or_input_path")}
                />
              </VStack>

              <HStack spacing="$2" flexWrap="wrap" alignItems="center">
                <Button
                  size="sm"
                  colorScheme="accent"

                  loading={scanning()}
                  disabled={scanning() || !batchSrcDir().trim()}
                  onClick={() => void scanBatch()}
                >
                  {scanning()
                    ? t("manage.muxer.batch.scanning")
                    : t("manage.muxer.batch.scan")}
                </Button>
                <Show when={scanResp()}>
                  {(scan) => (
                    <HStack spacing="$2" flexWrap="wrap">
                      <Text fontSize="12px" color="var(--eb-muted)">
                        {t("manage.muxer.batch.scanned_files", {
                          count: scan().scanned_files,
                        })}
                      </Text>
                      <Text fontSize="12px" color="var(--eb-muted)">
                        {t("manage.muxer.batch.ignored_count", {
                          count: scan().ignored_count,
                        })}
                      </Text>
                      <Show when={scan().truncated}>
                        <TaskPill
                          label={t("manage.muxer.batch.truncated")}
                          tone="amber"
                          palette={p()}
                        />
                      </Show>
                    </HStack>
                  )}
                </Show>
              </HStack>
              <Show when={scanError()}>
                <Text fontSize="12px" color="var(--eb-rose-text)" role="alert">
                  {scanError()}
                </Text>
              </Show>

              <Show when={batchSameDir()}>
                <Box
                  w="$full"
                  p="$3"
                  rounded="$md"
                  bgColor="var(--eb-rose-bg)"
                  color="var(--eb-rose-text)"
                >
                  <Text fontSize="12px" fontWeight="600" role="alert">
                    {t("manage.muxer.batch.same_dir_error")}
                  </Text>
                </Box>
              </Show>

              <Show when={scanResp()}>
                {(scan) => (
                  <VStack w="$full" alignItems="start" spacing="$3">
                    <HStack spacing="$2" flexWrap="wrap" alignItems="center">
                      <TaskSectionTitle
                        label={t("manage.muxer.batch.groups")}
                      />
                      <Text fontSize="12px" color="var(--eb-muted)">
                        {t("manage.muxer.batch.selected_count", {
                          count: selectedBases().length,
                        })}
                      </Text>
                      <Button
                        size="xs"
                        variant="outline"
                        colorScheme="neutral"
                        aria-label={t("manage.muxer.batch.select_all")}
                        disabled={
                          scan().groups.filter((group) => !group.blocked)
                            .length === 0
                        }
                        onClick={selectAllBases}
                      >
                        {t("manage.muxer.batch.select_all")}
                      </Button>
                      <Button
                        size="xs"
                        variant="outline"
                        colorScheme="neutral"
                        aria-label={t("manage.muxer.batch.select_none")}
                        disabled={selectedBases().length === 0}
                        onClick={clearSelectedBases}
                      >
                        {t("manage.muxer.batch.select_none")}
                      </Button>
                    </HStack>
                    <Show
                      when={
                        scan().groups.filter((group) => !group.blocked).length >
                        maxBatchGroups()
                      }
                    >
                      <Text fontSize="11px" color="var(--eb-amber-text)">
                        {t("manage.muxer.batch.selection_capped", {
                          max: maxBatchGroups(),
                          total: scan().groups.filter((group) => !group.blocked)
                            .length,
                        })}
                      </Text>
                    </Show>
                    <Show
                      when={scan().groups.length > 0}
                      fallback={
                        <Text color="var(--eb-muted)">
                          {t("manage.muxer.batch.no_groups")}
                        </Text>
                      }
                    >
                      <VStack w="$full" alignItems="stretch" spacing="$2">
                        <For each={scan().groups}>
                          {(group) => {
                            const validationFor = () =>
                              batchValidation()?.results.find(
                                (result) => result.base === group.base,
                              )
                            return (
                              <Box
                                w="$full"
                                p="10px"
                                borderWidth="1px"
                                borderColor="var(--eb-card-border)"
                                rounded="8px"
                                bgColor="var(--eb-panel)"
                              >
                                <VStack
                                  w="$full"
                                  alignItems="start"
                                  spacing="$2"
                                >
                                  <HStack
                                    w="$full"
                                    spacing="$2"
                                    alignItems="center"
                                    flexWrap="wrap"
                                  >
                                    <Checkbox
                                      aria-label={group.base}
                                      checked={selectedBases().includes(
                                        group.base,
                                      )}
                                      disabled={
                                        group.blocked ||
                                        (!selectedBases().includes(
                                          group.base,
                                        ) &&
                                          selectedBases().length >=
                                            maxBatchGroups())
                                      }
                                      onChange={(e) =>
                                        toggleBase(
                                          group.base,
                                          e.currentTarget.checked,
                                        )
                                      }
                                    />
                                    <VStack
                                      flex="1"
                                      minW="0"
                                      alignItems="start"
                                      spacing="0"
                                    >
                                      <Text fontSize="12px" fontWeight="600">
                                        {baseDisplayName(group.video.path)}
                                      </Text>
                                      <Text
                                        fontSize="11px"
                                        color="var(--eb-muted)"
                                        fontFamily="$mono"
                                        css={{ wordBreak: "break-all" }}
                                      >
                                        {group.video.path} ·{" "}
                                        {getFileSize(group.video.size)}
                                      </Text>
                                    </VStack>
                                    <Show when={group.blocked}>
                                      <TaskPill
                                        label={t("manage.muxer.batch.blocked")}
                                        tone="rose"
                                        palette={p()}
                                      />
                                    </Show>
                                  </HStack>
                                  <Show when={group.sidecars.length > 0}>
                                    <HStack spacing="$1" flexWrap="wrap">
                                      <For each={group.sidecars}>
                                        {(sidecar) => (
                                          <TaskPill
                                            label={[
                                              sidecar.kind,
                                              sidecar.language,
                                              sidecar.name,
                                            ]
                                              .filter(Boolean)
                                              .join(" · ")}
                                            tone="sky"
                                            palette={p()}
                                          />
                                        )}
                                      </For>
                                    </HStack>
                                  </Show>
                                  <For each={group.warnings}>
                                    {(warning) => (
                                      <Text
                                        fontSize="11px"
                                        color="var(--eb-amber-text)"
                                      >
                                        {[warning.code, warning.message]
                                          .filter(Boolean)
                                          .join(": ")}
                                      </Text>
                                    )}
                                  </For>
                                  <For each={group.block_reasons}>
                                    {(reason) => (
                                      <Text
                                        fontSize="11px"
                                        color="var(--eb-rose-text)"
                                      >
                                        {reason}
                                      </Text>
                                    )}
                                  </For>
                                  <Show when={validationFor()}>
                                    {(result) => (
                                      <VStack alignItems="start" spacing="$1">
                                        <HStack spacing="$2" flexWrap="wrap">
                                          <Show
                                            when={result().valid}
                                            fallback={
                                              <TaskPill
                                                label={t(
                                                  "manage.muxer.batch.invalid",
                                                )}
                                                tone="rose"
                                                palette={p()}
                                                dot
                                              />
                                            }
                                          >
                                            <TaskPill
                                              label={t(
                                                "manage.muxer.batch.valid",
                                              )}
                                              tone="emerald"
                                              palette={p()}
                                              dot
                                            />
                                          </Show>
                                          <Show
                                            when={result().output?.conflict}
                                          >
                                            <TaskPill
                                              label={t(
                                                "manage.muxer.batch.output_conflict",
                                              )}
                                              tone="amber"
                                              palette={p()}
                                            />
                                          </Show>
                                          <Text
                                            fontSize="11px"
                                            color="var(--eb-muted)"
                                          >
                                            {t(
                                              "manage.muxer.batch.sidecar_count",
                                              {
                                                count: result().sidecar_count,
                                              },
                                            )}
                                          </Text>
                                        </HStack>
                                        <Show when={result().output}>
                                          {(output) => (
                                            <Text
                                              fontSize="11px"
                                              color="var(--eb-muted)"
                                              fontFamily="$mono"
                                              css={{
                                                wordBreak: "break-all",
                                              }}
                                            >
                                              {output().path}
                                            </Text>
                                          )}
                                        </Show>
                                        <Show when={result().error}>
                                          <Text
                                            fontSize="11px"
                                            color="var(--eb-rose-text)"
                                          >
                                            {[
                                              result().error_code,
                                              result().error,
                                            ]
                                              .filter(Boolean)
                                              .join(": ")}
                                          </Text>
                                        </Show>
                                        <For each={result().warnings}>
                                          {(warning) => (
                                            <Text
                                              fontSize="11px"
                                              color="var(--eb-amber-text)"
                                            >
                                              {[warning.code, warning.message]
                                                .filter(Boolean)
                                                .join(": ")}
                                            </Text>
                                          )}
                                        </For>
                                      </VStack>
                                    )}
                                  </Show>
                                </VStack>
                              </Box>
                            )
                          }}
                        </For>
                      </VStack>
                    </Show>

                    <Show when={scan().unmatched.length > 0}>
                      <VStack w="$full" alignItems="start" spacing="$1">
                        <TaskSectionTitle
                          label={t("manage.muxer.batch.unmatched")}
                        />
                        <For each={scan().unmatched}>
                          {(item) => (
                            <VStack alignItems="start" spacing="0">
                              <Text
                                fontSize="12px"
                                fontFamily="$mono"
                                css={{ wordBreak: "break-all" }}
                              >
                                {item.path}
                              </Text>
                              <Text fontSize="11px" color="var(--eb-rose-text)">
                                {[item.reason, item.message]
                                  .filter(Boolean)
                                  .join(": ")}
                              </Text>
                            </VStack>
                          )}
                        </For>
                      </VStack>
                    </Show>
                  </VStack>
                )}
              </Show>

              <VStack w="$full" alignItems="start" spacing="$2">
                <Text fontWeight="600">
                  {t("manage.muxer.batch.destination_folder")}
                </Text>
                <FolderPicker
                  id="muxer-batch-destination"
                  value={batchDstDir()}
                  onChange={onBatchDstChange}
                  placeholder={t("global.choose_or_input_path")}
                />
                <Show when={!batchDstDir().trim()}>
                  <Text fontSize="11px" color="var(--eb-amber-text)">
                    {t("manage.muxer.destination_required")}
                  </Text>
                </Show>
              </VStack>

              <HStack spacing="$4" flexWrap="wrap">
                <Checkbox
                  checked={batchOverwrite()}
                  onChange={(e) => setBatchOverwrite(e.currentTarget.checked)}
                >
                  {t("manage.muxer.overwrite")}
                </Checkbox>
                <Checkbox
                  checked={batchDeleteSource()}
                  onChange={(e) =>
                    setBatchDeleteSource(e.currentTarget.checked)
                  }
                >
                  {t("manage.muxer.delete_source")}
                </Checkbox>
              </HStack>

              <Show when={batchValidationError()}>
                <Text fontSize="12px" color="var(--eb-rose-text)" role="alert">
                  {batchValidationError()}
                </Text>
              </Show>
              <Show when={batchSubmitError()}>
                <Text fontSize="12px" color="var(--eb-rose-text)" role="alert">
                  {batchSubmitError()}
                </Text>
              </Show>

              <HStack spacing="$2" flexWrap="wrap" alignItems="center">
                <Button
                  size="sm"
                  colorScheme="neutral"
                  variant="outline"

                  loading={validatingBatch()}
                  disabled={!canValidateBatch()}
                  onClick={() => void validateBatch()}
                >
                  {validatingBatch()
                    ? t("manage.muxer.batch.validating")
                    : t("manage.muxer.batch.validate")}
                </Button>
                <Button
                  size="sm"
                  colorScheme="accent"

                  loading={submittingBatch()}
                  disabled={!canSubmitBatch()}
                  onClick={() => void submitBatch()}
                >
                  {submittingBatch()
                    ? t("manage.muxer.batch.submitting")
                    : t("manage.muxer.batch.submit")}
                </Button>
              </HStack>

              <Show when={batchResult()}>
                {(result) => (
                  <VStack w="$full" alignItems="start" spacing="$2">
                    <Text fontSize="12px" fontWeight="600">
                      {t("manage.muxer.batch.submit_success_summary", {
                        queued: result().summary.queued,
                        deduplicated: result().summary.deduplicated,
                        rejected: result().summary.rejected,
                      })}
                    </Text>
                    <Button
                      size="sm"
                      colorScheme="accent"
                      variant="outline"
                      onClick={() => to("/@manage/tasks/muxer-tasks")}
                    >
                      {t("manage.muxer.view_muxer_tasks")}
                    </Button>
                    <BatchResultsTable
                      results={result().results}
                      badgeLabel={batchResultBadge}
                      badgeColor={batchStatusColor}
                      jobLabel={t("manage.muxer.batch.job_id")}
                    />
                  </VStack>
                )}
              </Show>
              <Show when={batchErrorResults()}>
                {(results) => (
                  <BatchResultsTable
                    results={results()}
                    badgeLabel={batchResultBadge}
                    badgeColor={batchStatusColor}
                    jobLabel={t("manage.muxer.batch.job_id")}
                  />
                )}
              </Show>
            </TaskCard>
          </Show>
        </VStack>
      </Show>

      <MediaFilePicker
        opened={videoPickerOpen()}
        onClose={() => setVideoPickerOpen(false)}
        onSelect={onVideoSelected}
        role="video"
      />
      <MediaFilePicker
        opened={audioPickerOpen()}
        onClose={() => setAudioPickerOpen(false)}
        onSelect={onAudiosSelected}
        role="audio"
        multiple
      />
      <MediaFilePicker
        opened={subtitlePickerOpen()}
        onClose={() => setSubtitlePickerOpen(false)}
        onSelect={onSubtitlesSelected}
        role="subtitle"
        multiple
      />
    </TaskPage>
  )
}

const BatchResultsTable = (props: {
  results: MediaBatchJobResult[]
  badgeLabel: (status: string) => string
  badgeColor: (status: string) => "success" | "info" | "danger" | "neutral"
  jobLabel: string
}) => {
  const p = useTaskPalette()
  const tone = (status: string): BadgeTone => {
    switch (props.badgeColor(status)) {
      case "success":
        return "emerald"
      case "info":
        return "sky"
      case "danger":
        return "rose"
      default:
        return "neutral"
    }
  }
  return (
    <VStack w="$full" alignItems="stretch" spacing="6px">
      <For each={props.results}>
        {(result) => (
          <HStack
            w="$full"
            spacing="6px"
            alignItems="center"
            flexWrap="wrap"
            p="8px"
            rounded="6px"
            borderWidth="1px"
            borderColor={statusBorderColor(tone(result.status), p())}
            bgColor={p().panel}
            title={props.badgeLabel(result.status)}
          >
            <Text
              flex="1"
              minW="10rem"
              fontSize="12px"
              fontFamily="$mono"
              color={p().textSoft}
              css={{ wordBreak: "break-all" }}
            >
              {result.base}
            </Text>
            <Show when={result.job_id}>
              <Text fontSize="11px" color={p().muted}>
                {props.jobLabel}: {result.job_id}
              </Text>
            </Show>
            <Show when={result.error}>
              <Text fontSize="11px" color={p().roseText}>
                {[result.error_code, result.error].filter(Boolean).join(": ")}
              </Text>
            </Show>
          </HStack>
        )}
      </For>
    </VStack>
  )
}

export default Muxer

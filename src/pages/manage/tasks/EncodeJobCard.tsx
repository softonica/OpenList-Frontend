import {
  Box,
  Button,
  Checkbox,
  Flex,
  HStack,
  Text,
  VStack,
  useColorMode,
} from "@hope-ui/solid"
import type { SystemStyleObject } from "@hope-ui/solid"
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  onCleanup,
  onMount,
  Show,
} from "solid-js"
import { useT } from "~/hooks"
import type { EncodeJob, EncodeStatus } from "~/types/encode"
import {
  estimatedFinalBytes,
  formatClock,
  formatEta,
  totalFrames,
  transferBytesText,
} from "~/utils/encodeFormat"
import { getFileSize } from "~/utils"
import {
  darkPalette,
  encodeStatusTone,
  statusBorderColor,
  TaskPill,
  lightPalette,
} from "./taskUi"
import type { Palette } from "./taskUi"

export interface EncodeJobCardProps {
  job: EncodeJob
  queuePosition?: number
  pauseSupported: boolean
  selected: boolean
  expanded: boolean
  showSelection?: boolean
  onToggleSelected: (value: boolean) => void
  onToggleExpanded: () => void
  onPause: () => void
  onResume: () => void
  onCancel: () => void
}

const STATUS_KEY: Record<EncodeStatus, string> = {
  pending: "manage.encode_admin.status_waiting",
  downloading: "manage.encode_admin.status_downloading",
  encoding: "manage.encode_admin.status_encoding",
  paused: "manage.encode_admin.status_paused",
  uploading: "manage.encode_admin.status_uploading",
  done: "manage.encode_admin.status_done",
  failed: "manage.encode_admin.status_failed",
  cancelled: "manage.encode_admin.status_cancelled",
}

const ellipsis: SystemStyleObject = {
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
}

const baseName = (path: string) => {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path || "—"
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

const isFiniteNumber = (value?: number): value is number =>
  value !== undefined && Number.isFinite(value)

const formatCount = (value?: number) =>
  isFiniteNumber(value) ? Math.round(value).toLocaleString() : undefined

const formatLocal = (value?: string) => {
  if (!value) {
    return undefined
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return undefined
  }
  return date.toLocaleString()
}

const outputPath = (job: EncodeJob) =>
  job.output_path || [job.dst_dir, job.dst_name].filter(Boolean).join("/")

interface StatProps {
  label: string
  value: string
  title?: string
  palette: Palette
}

const Stat = (props: StatProps) => (
  <VStack alignItems="flex-start" spacing="0" minW="0">
    <Text
      fontSize="10px"
      fontWeight="500"
      color={props.palette.subtle}
      letterSpacing="0.04em"
      textTransform="uppercase"
    >
      {props.label}
    </Text>
    <Text
      fontSize="12px"
      fontWeight="500"
      color={props.palette.text}
      title={props.title}
      css={ellipsis}
    >
      {props.value}
    </Text>
  </VStack>
)

interface DetailProps {
  label: string
  value: string
  mono?: boolean
  danger?: boolean
  palette: Palette
}

const Detail = (props: DetailProps) => (
  <VStack alignItems="flex-start" spacing="0" minW="0">
    <Text
      fontSize="10px"
      fontWeight="500"
      color={props.palette.subtle}
      letterSpacing="0.04em"
      textTransform="uppercase"
    >
      {props.label}
    </Text>
    <Text
      fontSize="11px"
      color={props.danger ? props.palette.roseText : props.palette.textSoft}
      fontFamily={props.mono ? "$mono" : undefined}
      title={props.value}
      css={{ wordBreak: "break-all" }}
    >
      {props.value}
    </Text>
  </VStack>
)

export default function EncodeJobCard(props: EncodeJobCardProps) {
  const t = useT()
  const [confirmingCancel, setConfirmingCancel] = createSignal(false)
  const [segmentCount, setSegmentCount] = createSignal(40)

  createEffect(
    on(
      () => [props.job.id, props.job.status],
      () => setConfirmingCancel(false),
      { defer: true },
    ),
  )

  onMount(() => {
    const media = window.matchMedia("(max-width: 639px)")
    const update = () => setSegmentCount(media.matches ? 20 : 40)
    update()
    media.addEventListener("change", update)
    onCleanup(() => media.removeEventListener("change", update))
  })

  const { colorMode } = useColorMode()
  const p = createMemo<Palette>(() =>
    colorMode() === "light" ? lightPalette : darkPalette,
  )

  const status = () => props.job.status
  const statusLabel = () => t(STATUS_KEY[status()] ?? status())
  const statusTone = () => encodeStatusTone(status())

  const progress = () => {
    const value = props.job.progress
    return isFiniteNumber(value) ? clamp01(value) : 0
  }

  const segmentIndices = () =>
    Array.from({ length: segmentCount() }, (_, index) => index)

  const isTransfer = () =>
    status() === "downloading" || status() === "uploading"

  const filledCount = () => {
    if (status() === "done") {
      return segmentCount()
    }
    return Math.round(progress() * segmentCount())
  }

  const activeSegment = () => {
    if (status() === "encoding" || status() === "paused") {
      return progress() < 1
        ? Math.min(Math.max(filledCount() - 1, 0), segmentCount() - 1)
        : -1
    }
    if (isTransfer()) {
      return progress() < 1
        ? Math.min(Math.max(filledCount() - 1, 0), segmentCount() - 1)
        : -1
    }
    return -1
  }

  const hasFill = () => status() !== "pending"

  const segmentBackground = (index: number) => {
    if (!hasFill() || index >= filledCount()) {
      return p().border
    }
    return undefined
  }

  const segmentCss = (index: number): SystemStyleObject => {
    const styles: SystemStyleObject = {}
    if (isTransfer() && index === activeSegment()) {
      styles.backgroundImage = `linear-gradient(90deg, ${p().neutralBg}, ${p().neutralBorder}, ${p().neutralBg})`
      styles.backgroundSize = "200% 100%"
    } else if (hasFill() && index < filledCount()) {
      styles.backgroundImage = `linear-gradient(90deg, ${p().roseDot}, ${p().indigo})`
    }
    if (index === activeSegment()) {
      styles.boxShadow = `0 0 0 2px ${p().amberBorder}`
      styles.position = "relative"
      styles.zIndex = 1
    }
    return styles
  }

  const segmentClass = (index: number) => {
    const classes: string[] = []
    if (index === activeSegment() && status() === "encoding") {
      classes.push("encode-strip-pulse")
    }
    if (index === activeSegment() && isTransfer()) {
      classes.push("encode-strip-shimmer")
    }
    return classes.join(" ") || undefined
  }

  const chips = () => {
    const profile = props.job.profile
    const result: string[] = []
    if (profile?.video_codec) {
      result.push(profile.video_codec.toUpperCase())
    }
    if (props.job.resolved_encoder) {
      result.push(
        props.job.encoder_fallback
          ? `${props.job.resolved_encoder} (fallback)`
          : props.job.resolved_encoder,
      )
    }
    const gpuEncoder = props.job.resolved_encoder?.includes("nvenc") ?? false
    if (gpuEncoder && isFiniteNumber(profile?.gpu_cq)) {
      result.push(`CQ ${profile.gpu_cq}`)
    } else if (isFiniteNumber(profile?.crf)) {
      result.push(`CRF ${profile.crf}`)
    }
    const containerAudio = [profile?.container, profile?.audio_codec]
      .filter((value): value is string => Boolean(value))
      .map((value) => value.toUpperCase())
      .join(" / ")
    if (containerAudio) {
      result.push(containerAudio)
    }
    return result
  }

  const resolutionText = () => {
    const sw = props.job.source_width
    const sh = props.job.source_height
    const tw = props.job.target_width
    const th = props.job.target_height
    if (
      !isFiniteNumber(sw) ||
      !isFiniteNumber(sh) ||
      !isFiniteNumber(tw) ||
      !isFiniteNumber(th) ||
      sw <= 0 ||
      sh <= 0 ||
      tw <= 0 ||
      th <= 0
    ) {
      return undefined
    }
    return `${sw}×${sh} → ${tw}×${th}`
  }

  const durationText = () => {
    const duration = props.job.media_duration_sec
    return isFiniteNumber(duration) && duration > 0
      ? formatClock(duration)
      : undefined
  }

  // Resolution→target plus duration when the job has both; otherwise the
  // caller's status phrase so a legacy job never renders 0×0 or a fake arrow.
  const mediaSubline = (fallback = "") => {
    const resolution = resolutionText()
    if (!resolution) {
      return fallback
    }
    const duration = durationText()
    return duration ? `${resolution} · ${duration}` : resolution
  }

  const subline = () => {
    if (status() === "pending") {
      return isFiniteNumber(props.queuePosition)
        ? t("manage.encode_admin.queue_position", { n: props.queuePosition })
        : ""
    }
    return mediaSubline()
  }

  const progressText = () => {
    if (!isFiniteNumber(props.job.progress)) {
      return "—"
    }
    return `${Math.round(progress() * 100)}%`
  }

  const frameText = () => {
    const done = formatCount(props.job.frames_done)
    if (!done) {
      return "—"
    }
    const total = totalFrames(props.job)
    return total !== undefined ? `${done} / ~${formatCount(total)}` : done
  }

  const speedText = () => {
    const fps = isFiniteNumber(props.job.fps)
      ? `${
          props.job.fps >= 10
            ? Math.round(props.job.fps)
            : props.job.fps.toFixed(1)
        } fps`
      : undefined
    const speed = props.job.speed?.trim() || undefined
    if (fps && speed) {
      return `${fps} · ${speed}`
    }
    return fps ?? speed ?? "—"
  }

  const sizeText = () => {
    const outputBytes = props.job.output_bytes
    if (!isFiniteNumber(outputBytes) || outputBytes <= 0) {
      return "—"
    }
    const estimate = estimatedFinalBytes(props.job)
    const current = getFileSize(outputBytes)
    return estimate ? `${current} / ~${getFileSize(estimate)}` : current
  }

  const etaText = () => {
    if (status() === "uploading") {
      return "—"
    }
    return formatEta(props.job.eta)
  }

  const transferSpeedText = () => props.job.speed?.trim() || "—"

  const transferEtaText = () =>
    props.job.speed?.trim() ? formatEta(props.job.eta) : "—"

  const transferredText = () =>
    transferBytesText(props.job, (bytes) =>
      bytes > 0 ? getFileSize(bytes) : "0B",
    )

  const queueText = () =>
    isFiniteNumber(props.queuePosition) ? `#${props.queuePosition}` : "—"

  const createdText = () => formatLocal(props.job.created_at) ?? "—"

  const sourceText = () => {
    const bytes = props.job.source_bytes
    return isFiniteNumber(bytes) && bytes > 0 ? getFileSize(bytes) : "—"
  }

  const footerText = () => {
    switch (status()) {
      case "encoding": {
        const parts: string[] = []
        const source = props.job.source_bytes
        const estimate = estimatedFinalBytes(props.job)
        if (isFiniteNumber(source) && source > 0 && estimate) {
          const savings = Math.round((1 - estimate / source) * 100)
          if (Number.isFinite(savings) && savings >= 0) {
            parts.push(
              t("manage.encode_admin.space_saved", {
                percent: savings,
                source: getFileSize(source),
                output: getFileSize(estimate),
              }),
            )
          }
        }
        if (parts.length === 0) {
          if (isFiniteNumber(source) && source > 0) {
            parts.push(
              t("manage.encode_admin.source_size", {
                size: getFileSize(source),
              }),
            )
          }
          if (estimate) {
            parts.push(
              t("manage.encode_admin.estimated_size", {
                size: getFileSize(estimate),
              }),
            )
          }
        }
        return parts.join(" · ")
      }
      case "failed":
        return props.job.error_code
          ? `${props.job.error_code}: ${props.job.error || ""}`.trim()
          : props.job.error || ""
      default:
        return ""
    }
  }

  const canPause = () => props.pauseSupported && status() === "encoding"
  const canResume = () => props.pauseSupported && status() === "paused"

  const statsColumns = () =>
    status() === "paused"
      ? {
          "@initial": "repeat(2, minmax(0, 1fr))",
          "@sm": "repeat(3, minmax(0, 1fr))",
        }
      : "repeat(auto-fit, minmax(96px, 1fr))"

  const statsVariant = () => {
    switch (status()) {
      case "encoding":
        return "encoding"
      case "downloading":
      case "uploading":
        return "transfer"
      case "paused":
        return "paused"
      default:
        return "waiting"
    }
  }

  return (
    <VStack
      w="$full"
      alignItems="stretch"
      spacing="10px"
      p={{ "@initial": "10px", "@sm": "12px" }}
      rounded="8px"
      borderWidth="1px"
      borderColor={
        props.selected ? p().indigo : statusBorderColor(statusTone(), p())
      }
      bgColor={props.selected ? p().indigoBg : p().panel}
      minW="0"
      title={statusLabel()}
    >
      <Flex w="$full" alignItems="flex-start" gap="10px">
        <Show when={props.showSelection !== false}>
          <Box pt="2px" flexShrink={0}>
            <Checkbox
              aria-label={t("manage.encode_admin.select_job", {
                name: baseName(props.job.source_path),
              })}
              checked={props.selected}
              onChange={(e: any) =>
                props.onToggleSelected(e.target.checked as boolean)
              }
            />
          </Box>
        </Show>
        <VStack flex="1" minW="0" alignItems="flex-start" spacing="4px">
          <Text
            w="$full"
            fontSize="12px"
            fontWeight="600"
            color={p().text}
            title={props.job.source_path}
            css={ellipsis}
          >
            {baseName(props.job.source_path)}
          </Text>
          <Show when={subline()}>
            <Text
              fontSize="11px"
              color={p().muted}
              title={subline()}
              css={ellipsis}
            >
              {subline()}
            </Text>
          </Show>
          <HStack gap="6px" flexWrap="wrap">
            <For each={chips()}>
              {(chip) => <TaskPill label={chip} tone="neutral" palette={p()} />}
            </For>
          </HStack>
        </VStack>
      </Flex>

      <Box
        w="$full"
        rounded="6px"
        px="5px"
        py="4px"
        bgColor={p().input}
        borderWidth="1px"
        borderColor={p().borderSoft}
        aria-hidden="true"
        role="presentation"
      >
        <Box
          h="4px"
          css={{
            backgroundImage: `repeating-linear-gradient(90deg, transparent 0 5px, ${p().border} 5px 10px, transparent 10px 15px)`,
          }}
        />
        <HStack spacing="3px" py="4px" alignItems="stretch">
          <For each={segmentIndices()}>
            {(index) => (
              <Box
                flex="1"
                h="20px"
                rounded="1px"
                bg={segmentBackground(index)}
                css={segmentCss(index)}
                class={segmentClass(index)}
              />
            )}
          </For>
        </HStack>
        <Box
          h="4px"
          css={{
            backgroundImage: `repeating-linear-gradient(90deg, transparent 0 5px, ${p().border} 5px 10px, transparent 10px 15px)`,
          }}
        />
      </Box>

      <Box
        w="$full"
        display="grid"
        gridTemplateColumns={statsColumns()}
        gap="10px"
      >
        <Show
          when={statsVariant() === "transfer"}
          fallback={
            <Show
              when={statsVariant() === "paused"}
              fallback={
                <Show
                  when={statsVariant() === "waiting"}
                  fallback={
                    <>
                      <Stat
                        label={t("manage.encode_admin.stat_progress")}
                        value={progressText()}
                        palette={p()}
                      />
                      <Stat
                        label={t("manage.encode_admin.stat_frame")}
                        value={frameText()}
                        palette={p()}
                      />
                      <Stat
                        label={t("manage.encode_admin.stat_speed")}
                        value={speedText()}
                        palette={p()}
                      />
                      <Stat
                        label={t("manage.encode_admin.stat_size")}
                        value={sizeText()}
                        palette={p()}
                      />
                      <Stat
                        label={t("manage.encode_admin.stat_eta")}
                        value={etaText()}
                        palette={p()}
                      />
                    </>
                  }
                >
                  <Stat
                    label={t("manage.encode_admin.stat_queue")}
                    value={queueText()}
                    palette={p()}
                  />
                  <Stat
                    label={t("manage.encode_admin.stat_created")}
                    value={createdText()}
                    palette={p()}
                  />
                  <Stat
                    label={t("manage.encode_admin.source")}
                    value={sourceText()}
                    palette={p()}
                  />
                </Show>
              }
            >
              <Stat
                label={t("manage.encode_admin.stat_progress")}
                value={progressText()}
                palette={p()}
              />
              <Stat
                label={t("manage.encode_admin.stat_frame")}
                value={frameText()}
                palette={p()}
              />
              <Stat
                label={t("manage.encode_admin.stat_size")}
                value={sizeText()}
                palette={p()}
              />
            </Show>
          }
        >
          <Stat
            label={t("manage.encode_admin.stat_progress")}
            value={progressText()}
            palette={p()}
          />
          <Stat
            label={t("manage.encode_admin.stat_transferred")}
            value={transferredText()}
            palette={p()}
          />
          <Stat
            label={t("manage.encode_admin.stat_speed")}
            value={transferSpeedText()}
            palette={p()}
          />
          <Stat
            label={t("manage.encode_admin.stat_eta")}
            value={transferEtaText()}
            palette={p()}
          />
        </Show>
      </Box>

      <Show when={footerText()}>
        <Text
          fontSize="11px"
          color={p().muted}
          css={{ wordBreak: "break-word" }}
        >
          {footerText()}
        </Text>
      </Show>

      <HStack w="$full" spacing="6px" flexWrap="wrap" alignItems="center">
        <Show when={canPause()}>
          <Button
            size="xs"
            colorScheme="warning"
            aria-label={t("manage.encode_admin.pause_job")}
            title={t("manage.encode_admin.pause_job")}
            onClick={props.onPause}
          >
            {t("manage.encode_admin.pause")}
          </Button>
        </Show>
        <Show when={canResume()}>
          <Button
            size="xs"
            colorScheme="accent"
            aria-label={t("manage.encode_admin.resume_job")}
            title={t("manage.encode_admin.resume_job")}
            onClick={props.onResume}
          >
            {t("manage.encode_admin.resume")}
          </Button>
        </Show>
        <Show
          when={!confirmingCancel()}
          fallback={
            <HStack spacing="6px" alignItems="center" flexWrap="wrap">
              <Text fontSize="11px" color={p().muted}>
                {t("manage.encode_admin.confirm_cancel_job")}
              </Text>
              <Button
                size="xs"
                colorScheme="danger"
                onClick={() => {
                  setConfirmingCancel(false)
                  props.onCancel()
                }}
              >
                {t("manage.encode_admin.confirm_yes")}
              </Button>
              <Button
                size="xs"
                colorScheme="neutral"
                onClick={() => setConfirmingCancel(false)}
              >
                {t("manage.encode_admin.confirm_no")}
              </Button>
            </HStack>
          }
        >
          <Button
            size="xs"
            colorScheme="danger"
            aria-label={t("manage.encode_admin.cancel_job")}
            title={t("manage.encode_admin.cancel_job")}
            onClick={() => setConfirmingCancel(true)}
          >
            {t("manage.encode_admin.cancel")}
          </Button>
        </Show>
        <Box flex="1" />
        <Button
          size="xs"
          colorScheme="neutral"
          aria-label={
            props.expanded
              ? t("manage.encode_admin.hide_details")
              : t("manage.encode_admin.show_details")
          }
          title={
            props.expanded
              ? t("manage.encode_admin.hide_details")
              : t("manage.encode_admin.show_details")
          }
          onClick={props.onToggleExpanded}
        >
          <Text fontSize="11px">{t("manage.encode_admin.details")}</Text>
        </Button>
      </HStack>

      <Show when={props.expanded}>
        <Box
          w="$full"
          p="10px"
          rounded="6px"
          borderWidth="1px"
          borderColor={p().cardBorder}
          bgColor={p().input}
          css={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
            gap: "10px",
          }}
        >
          <Detail
            label={t("manage.encode_admin.detail_id")}
            value={props.job.id}
            mono
            palette={p()}
          />
          <Detail
            label={t("manage.encode_admin.detail_owner")}
            value={props.job.owner_id || "—"}
            mono
            palette={p()}
          />
          <Detail
            label={t("manage.encode_admin.detail_created")}
            value={formatLocal(props.job.created_at) ?? "—"}
            palette={p()}
          />
          <Detail
            label={t("manage.encode_admin.detail_started")}
            value={formatLocal(props.job.started_at) ?? "—"}
            palette={p()}
          />
          <Detail
            label={t("manage.encode_admin.detail_paused")}
            value={formatLocal(props.job.paused_at) ?? "—"}
            palette={p()}
          />
          <Detail
            label={t("manage.encode_admin.detail_finished")}
            value={formatLocal(props.job.finished_at) ?? "—"}
            palette={p()}
          />
          <Detail
            label={t("manage.encode_admin.detail_resolution")}
            value={resolutionText() ?? "—"}
            palette={p()}
          />
          <Detail
            label={t("manage.encode_admin.detail_duration")}
            value={durationText() ?? "—"}
            palette={p()}
          />
          <Detail
            label={t("manage.encode_admin.detail_output")}
            value={outputPath(props.job) || "—"}
            mono
            palette={p()}
          />
          <Detail
            label={t("manage.encode_admin.detail_thread")}
            value={`${props.job.threads_requested ?? "—"} / ${
              props.job.threads_effective ?? "—"
            }`}
            palette={p()}
          />
          <Show when={props.job.error_code || props.job.error}>
            <Detail
              label={t("manage.encode_admin.detail_error")}
              value={`${props.job.error_code ?? ""}${
                props.job.error ? `: ${props.job.error}` : ""
              }`}
              danger
              palette={p()}
            />
          </Show>
        </Box>
      </Show>
    </VStack>
  )
}

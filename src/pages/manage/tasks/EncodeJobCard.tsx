import {
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  HStack,
  Icon,
  IconButton,
  Spacer,
  Text,
  VStack,
  useColorModeValue,
} from "@hope-ui/solid"
import type { SystemStyleObject } from "@hope-ui/solid"
import {
  BsChevronDown,
  BsFilm,
  BsPauseFill,
  BsPlayFill,
  BsXCircle,
} from "solid-icons/bs"
import {
  createEffect,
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
} from "~/utils/encodeFormat"
import { getFileSize } from "~/utils"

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

const STATUS_COLOR: Record<
  EncodeStatus,
  "neutral" | "info" | "accent" | "warning" | "success" | "danger"
> = {
  pending: "neutral",
  downloading: "info",
  encoding: "accent",
  paused: "warning",
  uploading: "info",
  done: "success",
  failed: "danger",
  cancelled: "danger",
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
}

const Stat = (props: StatProps) => (
  <VStack alignItems="flex-start" spacing="0" minW="0">
    <Text fontSize="$xs" color="$neutral10" letterSpacing="0.04em">
      {props.label}
    </Text>
    <Text
      fontSize="$sm"
      fontWeight="$medium"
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
}

const Detail = (props: DetailProps) => (
  <VStack alignItems="flex-start" spacing="0" minW="0">
    <Text fontSize="$xs" color="$neutral10" letterSpacing="0.04em">
      {props.label}
    </Text>
    <Text
      fontSize="$xs"
      color={props.danger ? "$danger11" : "$neutral12"}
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

  const cardBg = useColorModeValue("$neutral1", "$neutral2")
  const selectedBg = useColorModeValue("$accent2", "$accent3")
  const tileBg = useColorModeValue("$neutral3", "$neutral4")
  const detailBg = useColorModeValue("$neutral2", "$neutral3")
  const stripBg = useColorModeValue("$neutral12", "$neutral4")
  const emptySegmentBg = useColorModeValue("$neutral9", "$neutral7")

  const status = () => props.job.status
  const statusLabel = () => t(STATUS_KEY[status()] ?? status())
  const statusColor = () => STATUS_COLOR[status()] ?? "neutral"

  const progress = () => {
    const value = props.job.progress
    return isFiniteNumber(value) ? clamp01(value) : 0
  }

  const segmentIndices = () =>
    Array.from({ length: segmentCount() }, (_, index) => index)

  const filledCount = () => {
    if (status() === "uploading" || status() === "done") {
      return segmentCount()
    }
    return Math.round(progress() * segmentCount())
  }

  const activeSegment = () =>
    (status() === "encoding" || status() === "paused") && progress() < 1
      ? Math.min(Math.max(filledCount() - 1, 0), segmentCount() - 1)
      : -1

  const isShimmer = () => status() === "downloading"
  const hasFill = () => status() !== "pending" && status() !== "downloading"

  const segmentBackground = (index: number) => {
    if (isShimmer()) {
      return undefined
    }
    if (!hasFill() || index >= filledCount()) {
      return emptySegmentBg()
    }
    return undefined
  }

  const segmentCss = (index: number): SystemStyleObject => {
    const styles: SystemStyleObject = {}
    if (isShimmer()) {
      styles.backgroundImage =
        "linear-gradient(90deg, $neutral9, $neutral11, $neutral9)"
      styles.backgroundSize = "200% 100%"
    } else if (hasFill() && index < filledCount()) {
      styles.backgroundImage = "linear-gradient(90deg, $danger9, $accent9)"
    }
    if (index === activeSegment()) {
      styles.boxShadow = "0 0 0 2px $warning8"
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
    if (isShimmer()) {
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
  const mediaSubline = (fallback: string) => {
    const resolution = resolutionText()
    if (!resolution) {
      return fallback
    }
    const duration = durationText()
    return duration ? `${resolution} · ${duration}` : resolution
  }

  const subline = () => {
    switch (status()) {
      case "pending":
        return isFiniteNumber(props.queuePosition)
          ? `${t("manage.encode_admin.waiting_slot")} · ${t(
              "manage.encode_admin.queue_position",
              { n: props.queuePosition },
            )}`
          : t("manage.encode_admin.waiting_slot")
      case "downloading":
        return t("manage.encode_admin.downloading_source")
      case "encoding":
        return mediaSubline(t("manage.encode_admin.encoding_now"))
      case "paused":
        return mediaSubline(t("manage.encode_admin.status_paused"))
      case "uploading":
        return mediaSubline(t("manage.encode_admin.uploading_output"))
      case "done":
        return t("manage.encode_admin.status_done")
      case "failed":
        return props.job.error_code
          ? `${t("manage.encode_admin.status_failed")} · ${
              props.job.error_code
            }`
          : t("manage.encode_admin.status_failed")
      case "cancelled":
        return t("manage.encode_admin.status_cancelled")
      default:
        return status()
    }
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
      case "paused": {
        const since = formatLocal(props.job.paused_at)
        const held = t("manage.encode_admin.slot_held")
        return since
          ? `${t("manage.encode_admin.paused_since", {
              time: since,
            })} · ${held}`
          : `${t("manage.encode_admin.status_paused")} · ${held}`
      }
      case "pending": {
        const parts: string[] = []
        if (isFiniteNumber(props.queuePosition)) {
          parts.push(
            t("manage.encode_admin.queue_position", {
              n: props.queuePosition,
            }),
          )
        }
        const created = formatLocal(props.job.created_at)
        if (created) {
          parts.push(t("manage.encode_admin.created_at", { time: created }))
        }
        return parts.join(" · ")
      }
      case "downloading": {
        const bytes = props.job.source_bytes
        const size =
          isFiniteNumber(bytes) && bytes > 0 ? getFileSize(bytes) : undefined
        const label = t("manage.encode_admin.downloading_source")
        return size ? `${label} · ${size}` : label
      }
      case "uploading": {
        const bytes = props.job.output_bytes
        const size =
          isFiniteNumber(bytes) && bytes > 0 ? getFileSize(bytes) : undefined
        const label = t("manage.encode_admin.uploading_output")
        return size ? `${label} · ${size}` : label
      }
      case "done": {
        const finished = formatLocal(props.job.finished_at)
        return finished
          ? t("manage.encode_admin.done_at", { time: finished })
          : t("manage.encode_admin.status_done")
      }
      case "failed":
        return props.job.error_code
          ? `${props.job.error_code}: ${props.job.error || ""}`.trim()
          : props.job.error || t("manage.encode_admin.status_failed")
      case "cancelled":
        return t("manage.encode_admin.status_cancelled")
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
      case "uploading":
        return "uploading"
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
      spacing="$3"
      p="$3"
      rounded="$lg"
      borderWidth="1px"
      borderColor={props.selected ? "$accent8" : "$neutral5"}
      bg={props.selected ? selectedBg() : cardBg()}
      shadow="$sm"
      minW="0"
    >
      <Flex w="$full" alignItems="flex-start" gap="$3">
        <Show when={props.showSelection !== false}>
          <Checkbox
            mt="$1"
            aria-label={t("manage.encode_admin.select_job", {
              name: baseName(props.job.source_path),
            })}
            checked={props.selected}
            onChange={(e: any) =>
              props.onToggleSelected(e.target.checked as boolean)
            }
          />
        </Show>
        <Flex
          w="40px"
          h="40px"
          flexShrink={0}
          alignItems="center"
          justifyContent="center"
          rounded="$md"
          borderWidth="1px"
          borderColor="$neutral5"
          bg={tileBg()}
          color="$accent9"
        >
          <Icon as={BsFilm} boxSize="$5" />
        </Flex>
        <VStack flex="1" minW="0" alignItems="flex-start" spacing="$1">
          <Text
            w="$full"
            fontWeight="$semibold"
            title={props.job.source_path}
            css={ellipsis}
          >
            {baseName(props.job.source_path)}
          </Text>
          <Text fontSize="$xs" color="$neutral11" css={ellipsis}>
            {subline()}
          </Text>
          <HStack gap="$1" flexWrap="wrap">
            <For each={chips()}>
              {(chip) => (
                <Badge colorScheme="neutral" variant="subtle">
                  {chip}
                </Badge>
              )}
            </For>
            <Badge colorScheme={statusColor()}>{statusLabel()}</Badge>
          </HStack>
        </VStack>
      </Flex>

      <Box
        w="$full"
        rounded="$md"
        px="5px"
        py="4px"
        bg={stripBg()}
        aria-hidden="true"
        role="presentation"
      >
        <Box
          h="4px"
          css={{
            backgroundImage:
              "repeating-linear-gradient(90deg, transparent 0 5px, rgba(255,255,255,0.22) 5px 10px, transparent 10px 15px)",
          }}
        />
        <HStack spacing="3px" py="4px" alignItems="stretch">
          <For each={segmentIndices()}>
            {(index) => (
              <Box
                flex="1"
                h="22px"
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
            backgroundImage:
              "repeating-linear-gradient(90deg, transparent 0 5px, rgba(255,255,255,0.22) 5px 10px, transparent 10px 15px)",
          }}
        />
      </Box>

      <Box
        w="$full"
        display="grid"
        gridTemplateColumns={statsColumns()}
        gap="$3"
      >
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
                  />
                  <Stat
                    label={t("manage.encode_admin.stat_frame")}
                    value={frameText()}
                  />
                  <Show when={statsVariant() === "encoding"}>
                    <Stat
                      label={t("manage.encode_admin.stat_speed")}
                      value={speedText()}
                    />
                  </Show>
                  <Stat
                    label={t("manage.encode_admin.stat_size")}
                    value={sizeText()}
                  />
                  <Stat
                    label={t("manage.encode_admin.stat_eta")}
                    value={etaText()}
                  />
                </>
              }
            >
              <Stat
                label={t("manage.encode_admin.stat_queue")}
                value={queueText()}
              />
              <Stat
                label={t("manage.encode_admin.stat_created")}
                value={createdText()}
              />
              <Stat
                label={t("manage.encode_admin.source")}
                value={sourceText()}
              />
            </Show>
          }
        >
          <Stat
            label={t("manage.encode_admin.stat_progress")}
            value={progressText()}
          />
          <Stat
            label={t("manage.encode_admin.stat_frame")}
            value={frameText()}
          />
          <Stat label={t("manage.encode_admin.stat_size")} value={sizeText()} />
        </Show>
      </Box>

      <Show when={footerText()}>
        <Text
          fontSize="$xs"
          color="$neutral11"
          css={{ wordBreak: "break-word" }}
        >
          {footerText()}
        </Text>
      </Show>

      <HStack w="$full" spacing="$2" flexWrap="wrap" alignItems="center">
        <Show when={canPause()}>
          <IconButton
            size="sm"
            colorScheme="warning"
            aria-label={t("manage.encode_admin.pause_job")}
            title={t("manage.encode_admin.pause_job")}
            icon={<BsPauseFill />}
            onClick={props.onPause}
          />
        </Show>
        <Show when={canResume()}>
          <IconButton
            size="sm"
            colorScheme="accent"
            aria-label={t("manage.encode_admin.resume_job")}
            title={t("manage.encode_admin.resume_job")}
            icon={<BsPlayFill />}
            onClick={props.onResume}
          />
        </Show>
        <Show
          when={!confirmingCancel()}
          fallback={
            <HStack spacing="$2" alignItems="center">
              <Text fontSize="$xs" color="$neutral11">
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
          <IconButton
            size="sm"
            colorScheme="danger"
            aria-label={t("manage.encode_admin.cancel_job")}
            title={t("manage.encode_admin.cancel_job")}
            icon={<BsXCircle />}
            onClick={() => setConfirmingCancel(true)}
          />
        </Show>
        <Spacer />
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
          <HStack spacing="$1" alignItems="center">
            <span
              style={{
                display: "inline-flex",
                transform: props.expanded ? "rotate(180deg)" : "none",
                transition: "transform 0.15s",
              }}
            >
              <BsChevronDown size={14} />
            </span>
            <Text fontSize="$xs">{t("manage.encode_admin.details")}</Text>
          </HStack>
        </Button>
      </HStack>

      <Show when={props.expanded}>
        <Box
          w="$full"
          p="$3"
          rounded="$md"
          borderWidth="1px"
          borderColor="$neutral5"
          bg={detailBg()}
          css={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: "$3",
          }}
        >
          <Detail
            label={t("manage.encode_admin.detail_id")}
            value={props.job.id}
            mono
          />
          <Detail
            label={t("manage.encode_admin.detail_owner")}
            value={props.job.owner_id || "—"}
            mono
          />
          <Detail
            label={t("manage.encode_admin.detail_created")}
            value={formatLocal(props.job.created_at) ?? "—"}
          />
          <Detail
            label={t("manage.encode_admin.detail_started")}
            value={formatLocal(props.job.started_at) ?? "—"}
          />
          <Detail
            label={t("manage.encode_admin.detail_paused")}
            value={formatLocal(props.job.paused_at) ?? "—"}
          />
          <Detail
            label={t("manage.encode_admin.detail_finished")}
            value={formatLocal(props.job.finished_at) ?? "—"}
          />
          <Detail
            label={t("manage.encode_admin.detail_resolution")}
            value={resolutionText() ?? "—"}
          />
          <Detail
            label={t("manage.encode_admin.detail_duration")}
            value={durationText() ?? "—"}
          />
          <Detail
            label={t("manage.encode_admin.detail_output")}
            value={outputPath(props.job) || "—"}
            mono
          />
          <Detail
            label={t("manage.encode_admin.detail_thread")}
            value={`${props.job.threads_requested ?? "—"} / ${
              props.job.threads_effective ?? "—"
            }`}
          />
          <Show when={props.job.error_code || props.job.error}>
            <Detail
              label={t("manage.encode_admin.detail_error")}
              value={`${props.job.error_code ?? ""}${
                props.job.error ? `: ${props.job.error}` : ""
              }`}
              danger
            />
          </Show>
        </Box>
      </Show>
    </VStack>
  )
}

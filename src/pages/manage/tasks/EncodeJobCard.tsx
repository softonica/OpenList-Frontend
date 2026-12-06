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
import type { EncodeJob, EncodeStatus } from "~/types/encode"
import {
  estimatedFinalBytes,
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
  onToggleSelected: (value: boolean) => void
  onToggleExpanded: () => void
  onPause: () => void
  onResume: () => void
  onCancel: () => void
}

const STATUS_LABEL: Record<EncodeStatus, string> = {
  pending: "Menunggu",
  downloading: "Mengunduh",
  encoding: "Encoding",
  paused: "Dijeda",
  uploading: "Mengunggah",
  done: "Selesai",
  failed: "Gagal",
  cancelled: "Dibatalkan",
}

const STATUS_COLOR: Record<
  EncodeStatus,
  "neutral" | "info" | "warning" | "success" | "danger"
> = {
  pending: "neutral",
  downloading: "info",
  encoding: "warning",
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
  const statusLabel = () => STATUS_LABEL[status()] ?? status()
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
    status() === "encoding" && progress() < 1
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
    if (index === activeSegment()) {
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
    if (isFiniteNumber(profile?.crf)) {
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

  const subline = () => {
    switch (status()) {
      case "pending":
        return isFiniteNumber(props.queuePosition)
          ? `Menunggu slot · antrean #${props.queuePosition}`
          : "Menunggu slot"
      case "downloading":
        return "Mengunduh sumber"
      case "encoding":
        return "Sedang encode"
      case "paused":
        return "Dijeda"
      case "uploading":
        return "Mengunggah hasil"
      case "done":
        return "Selesai"
      case "failed":
        return props.job.error_code
          ? `Gagal · ${props.job.error_code}`
          : "Gagal"
      case "cancelled":
        return "Dibatalkan"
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
            parts.push(`Hemat ~${savings}%`)
          }
        }
        if (isFiniteNumber(source) && source > 0) {
          parts.push(`Sumber ${getFileSize(source)}`)
        }
        if (estimate) {
          parts.push(`Estimasi ~${getFileSize(estimate)}`)
        }
        return parts.join(" · ")
      }
      case "paused": {
        const since = formatLocal(props.job.paused_at)
        return since
          ? `Dijeda sejak ${since} · menahan slot`
          : "Dijeda · menahan slot"
      }
      case "pending": {
        const parts: string[] = []
        if (isFiniteNumber(props.queuePosition)) {
          parts.push(`Antrean #${props.queuePosition}`)
        }
        const created = formatLocal(props.job.created_at)
        if (created) {
          parts.push(`Dibuat ${created}`)
        }
        return parts.join(" · ")
      }
      case "downloading": {
        const bytes = props.job.source_bytes
        const size =
          isFiniteNumber(bytes) && bytes > 0 ? ` · ${getFileSize(bytes)}` : ""
        return `Mengunduh sumber${size}`
      }
      case "uploading": {
        const bytes = props.job.output_bytes
        const size =
          isFiniteNumber(bytes) && bytes > 0 ? ` · ${getFileSize(bytes)}` : ""
        return `Mengunggah hasil${size}`
      }
      case "done": {
        const finished = formatLocal(props.job.finished_at)
        return finished ? `Selesai · ${finished}` : "Selesai"
      }
      case "failed":
        return props.job.error_code
          ? `${props.job.error_code}: ${props.job.error || ""}`.trim()
          : props.job.error || "Gagal"
      case "cancelled":
        return "Dibatalkan"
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
        <Checkbox
          mt="$1"
          checked={props.selected}
          onChange={(e: any) =>
            props.onToggleSelected(e.target.checked as boolean)
          }
        />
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
          when={status() === "paused"}
          fallback={
            <Show
              when={status() === "encoding" || status() === "uploading"}
              fallback={
                <>
                  <Stat label="Antrean" value={queueText()} />
                  <Stat label="Dibuat" value={createdText()} />
                  <Stat label="Sumber" value={sourceText()} />
                </>
              }
            >
              <Stat label="Progres" value={progressText()} />
              <Stat label="Frame" value={frameText()} />
              <Stat label="Kecepatan" value={speedText()} />
              <Stat label="Ukuran" value={sizeText()} />
              <Stat label="Sisa" value={etaText()} />
            </Show>
          }
        >
          <Stat label="Progres" value={progressText()} />
          <Stat label="Frame" value={frameText()} />
          <Stat label="Ukuran" value={sizeText()} />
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
            aria-label="Jeda job"
            title="Jeda job"
            icon={<BsPauseFill />}
            onClick={props.onPause}
          />
        </Show>
        <Show when={canResume()}>
          <IconButton
            size="sm"
            colorScheme="accent"
            aria-label="Lanjutkan job"
            title="Lanjutkan job"
            icon={<BsPlayFill />}
            onClick={props.onResume}
          />
        </Show>
        <Show
          when={!confirmingCancel()}
          fallback={
            <HStack spacing="$2" alignItems="center">
              <Text fontSize="$xs" color="$neutral11">
                Yakin?
              </Text>
              <Button
                size="xs"
                colorScheme="danger"
                onClick={() => {
                  setConfirmingCancel(false)
                  props.onCancel()
                }}
              >
                Ya
              </Button>
              <Button
                size="xs"
                colorScheme="neutral"
                onClick={() => setConfirmingCancel(false)}
              >
                Tidak
              </Button>
            </HStack>
          }
        >
          <IconButton
            size="sm"
            colorScheme="danger"
            aria-label="Batalkan job"
            title="Batalkan job"
            icon={<BsXCircle />}
            onClick={() => setConfirmingCancel(true)}
          />
        </Show>
        <Spacer />
        <Button
          size="xs"
          colorScheme="neutral"
          aria-label={
            props.expanded ? "Sembunyikan detail" : "Tampilkan detail"
          }
          title={props.expanded ? "Sembunyikan detail" : "Tampilkan detail"}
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
            <Text fontSize="$xs">Details</Text>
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
          <Detail label="ID" value={props.job.id} mono />
          <Detail label="Owner" value={props.job.owner_id || "—"} mono />
          <Detail
            label="Dibuat"
            value={formatLocal(props.job.created_at) ?? "—"}
          />
          <Detail
            label="Mulai"
            value={formatLocal(props.job.started_at) ?? "—"}
          />
          <Detail
            label="Dijeda"
            value={formatLocal(props.job.paused_at) ?? "—"}
          />
          <Detail
            label="Selesai"
            value={formatLocal(props.job.finished_at) ?? "—"}
          />
          <Detail label="Output" value={outputPath(props.job) || "—"} mono />
          <Detail
            label="Thread"
            value={`${props.job.threads_requested ?? "—"} / ${
              props.job.threads_effective ?? "—"
            }`}
          />
          <Show when={props.job.error_code || props.job.error}>
            <Detail
              label="Error"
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

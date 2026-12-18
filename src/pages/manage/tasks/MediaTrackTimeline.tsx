import { Box, HStack, Text, VStack } from "@hope-ui/solid"
import { createMemo, For, Show } from "solid-js"
import { useT } from "~/hooks"
import {
  buildTimelineBars,
  formatClock,
  type MediaTimelineBar,
} from "~/utils/mediaFormat"

export interface MediaTimelineTrack {
  id: string
  kind: "video" | "audio" | "subtitle"
  label: string
  durationSec: number
  trimStartSec?: number | null
  trimEndSec?: number | null
  delayMs?: number
}

export interface MediaTrackTimelineProps {
  tracks: MediaTimelineTrack[]
  totalDurationSec?: number
}

const ellipsis = {
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
} as const

/**
 * Proportional CSS bars per track (no waveform/thumbnails). Bar geometry
 * comes from `buildTimelineBars`, so trim narrows/shifts the bar and a
 * subtitle delay shifts it relative to the timeline start.
 */
export default function MediaTrackTimeline(props: MediaTrackTimelineProps) {
  const t = useT()

  const rows = createMemo(() => {
    const bars = buildTimelineBars(props.tracks, props.totalDurationSec)
    return bars
      .map((bar, index) => ({
        bar,
        track:
          props.tracks.find((candidate) => candidate.id === bar.id) ??
          props.tracks[index],
      }))
      .filter(
        (row): row is { bar: MediaTimelineBar; track: MediaTimelineTrack } =>
          row.track !== undefined,
      )
  })

  const metaText = (track: MediaTimelineTrack) => {
    const parts = [formatClock(track.durationSec)]
    if (track.trimStartSec != null || track.trimEndSec != null) {
      parts.push(
        `${formatClock(track.trimStartSec ?? 0)}–${formatClock(
          track.trimEndSec ?? track.durationSec,
        )}`,
      )
    }
    if (track.delayMs) {
      parts.push(`${track.delayMs > 0 ? `+${track.delayMs}` : track.delayMs}ms`)
    }
    return parts.join(" · ")
  }

  const ariaText = (track: MediaTimelineTrack) => {
    let text = t("manage.media_timeline.track_aria", {
      label: track.label,
      kind: track.kind,
      duration: formatClock(track.durationSec),
    })
    if (track.trimStartSec != null || track.trimEndSec != null) {
      text += `; ${t("manage.media_timeline.trim_aria", {
        start: formatClock(track.trimStartSec ?? 0),
        end: formatClock(track.trimEndSec ?? track.durationSec),
      })}`
    }
    if (track.delayMs) {
      text += `; ${t("manage.media_timeline.delay_aria", {
        delay: track.delayMs,
      })}`
    }
    return text
  }

  return (
    <VStack w="$full" alignItems="stretch" spacing="$2">
      <For each={rows()}>
        {({ bar, track }) => (
          <VStack w="$full" alignItems="stretch" spacing="$1" minW="0">
            <HStack w="$full" spacing="$2" alignItems="center" minW="0">
              <Text
                flex="1"
                minW="0"
                fontSize="12px"
                fontWeight="$medium"
                color="var(--eb-text)"
                title={track.label}
                css={ellipsis}
              >
                {track.label}
              </Text>
              <Text
                fontSize="11px"
                fontFamily="$mono"
                color="var(--eb-muted)"
                flexShrink={0}
              >
                {metaText(track)}
              </Text>
            </HStack>
            <Box
              w="$full"
              h="18px"
              rounded="$full"
              bg="var(--eb-border)"
              borderWidth="1px"
              borderColor="var(--eb-border-soft)"
              role="img"
              aria-label={ariaText(track)}
              title={ariaText(track)}
              css={{ position: "relative", overflow: "hidden" }}
            >
              <Box
                bg={bar.color}
                css={{
                  position: "absolute",
                  top: "0px",
                  bottom: "0px",
                  left: `${bar.startPct * 100}%`,
                  width: `${bar.widthPct * 100}%`,
                }}
              />
              <Show when={track.delayMs}>
                <Box
                  bg="var(--eb-text)"
                  title={t("manage.media_timeline.delay_aria", {
                    delay: track.delayMs ?? 0,
                  })}
                  css={{
                    position: "absolute",
                    top: "0px",
                    bottom: "0px",
                    left: `${bar.delayPct * 100}%`,
                    width: "2px",
                  }}
                />
              </Show>
            </Box>
          </VStack>
        )}
      </For>
    </VStack>
  )
}

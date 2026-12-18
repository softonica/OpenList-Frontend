import {
  Box,
  Button,
  Flex,
  HStack,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  VStack,
} from "@hope-ui/solid"
import type { SystemStyleObject } from "@hope-ui/solid"
import { createEffect, createSignal, For, on, Show } from "solid-js"
import { useT } from "~/hooks"
import type { MediaJobSummary, MediaStatus } from "~/types/media"
import {
  formatBytes,
  formatPercent,
  isActiveMediaStatus,
  mediaOutputName,
  outputPath as jobOutputPath,
  phaseLabelKey,
  progressIsIndeterminate,
  statusLabelKey,
} from "~/utils/mediaFormat"
import { statusBorderColor, TaskPill, useTaskPalette } from "./taskUi"
import type { BadgeTone, Palette } from "./taskUi"

export interface MediaJobCardProps {
  job: MediaJobSummary
  expanded: boolean
  onToggleExpanded: () => void
  onCancel: () => void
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

const formatLocal = (value?: string | null) => {
  if (!value) {
    return undefined
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return undefined
  }
  return date.toLocaleString()
}

const mediaStatusTone = (status: MediaStatus): BadgeTone => {
  switch (status) {
    case "downloading":
    case "uploading":
      return "sky"
    case "processing":
      return "indigo"
    case "pending":
      return "amber"
    case "done":
      return "emerald"
    case "failed":
      return "rose"
    case "cancelled":
    default:
      return "neutral"
  }
}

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

export default function MediaJobCard(props: MediaJobCardProps) {
  const t = useT()
  const p = useTaskPalette()
  const [confirmOpen, setConfirmOpen] = createSignal(false)

  // A stale confirmation must never survive a job/status change (e.g. a
  // polling refresh marking the job terminal underneath the open modal).
  createEffect(
    on(
      () => [props.job.id, props.job.status],
      () => setConfirmOpen(false),
      { defer: true },
    ),
  )

  const isActive = () => isActiveMediaStatus(props.job.status)
  const indeterminate = () => progressIsIndeterminate(props.job)

  const progressValue = () => {
    const value = props.job.progress
    if (!Number.isFinite(value)) {
      return 0
    }
    return Math.min(1, Math.max(0, value))
  }

  const progressText = () =>
    indeterminate()
      ? t("manage.media_tasks.progress_indeterminate")
      : formatPercent(props.job.progress)

  const titleText = () => {
    // Match the task list Name column: dst_name first, then the output
    // basename, and only then the source basename.
    if (props.job.dst_name) {
      return props.job.dst_name
    }
    const fromOutput = mediaOutputName(props.job)
    return fromOutput !== "—"
      ? fromOutput
      : baseName(props.job.source_path || jobOutputPath(props.job))
  }

  const destinationText = () =>
    jobOutputPath(props.job) || props.job.dst_dir || "—"

  const outputs = () => props.job.outputs ?? []
  const warnings = () => props.job.warnings ?? []
  const sourceOutcomes = () => props.job.source_outcomes ?? []

  const errorText = () => {
    const code = props.job.error_code
    const message = props.job.error
    if (code && message) {
      return `${code}: ${message}`
    }
    return code || message || ""
  }

  const warningText = (warning: {
    code: string
    message: string
    field?: string
  }) =>
    warning.field
      ? `${warning.code}: ${warning.message} (${warning.field})`
      : `${warning.code}: ${warning.message}`

  return (
    <VStack
      w="$full"
      alignItems="stretch"
      spacing="10px"
      p={{ "@initial": "10px", "@sm": "12px" }}
      rounded="8px"
      borderWidth="1px"
      borderColor={statusBorderColor(mediaStatusTone(props.job.status), p())}
      bgColor={p().panel}
      minW="0"
      title={t(statusLabelKey(props.job.status))}
    >
      <Flex w="$full" alignItems="flex-start" gap="10px">
        <VStack flex="1" minW="0" alignItems="flex-start" spacing="4px">
          <Text
            w="$full"
            fontSize="12px"
            fontWeight="600"
            color={p().text}
            title={destinationText()}
            css={ellipsis}
          >
            {titleText()}
          </Text>
          <HStack gap="6px" flexWrap="wrap">
            <TaskPill
              label={t(`manage.media_tasks.kind_${props.job.kind}`)}
              tone={props.job.kind === "mux" ? "indigo" : "sky"}
              palette={p()}
            />
            <TaskPill
              label={t(`manage.media_tasks.mode_${props.job.mode}`)}
              tone="neutral"
              palette={p()}
            />
          </HStack>
        </VStack>
      </Flex>

      <HStack w="$full" spacing="10px" alignItems="center">
        <Box
          flex="1"
          minW="0"
          h="6px"
          rounded="$full"
          bgColor={p().border}
          overflow="hidden"
          role="progressbar"
          aria-label={t("manage.media_tasks.progress")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={
            indeterminate() ? undefined : Math.round(progressValue() * 100)
          }
        >
          <Show when={!indeterminate()}>
            <Box
              h="$full"
              rounded="$full"
              css={{
                width: `${progressValue() * 100}%`,
                backgroundImage: `linear-gradient(90deg, ${p().skyDot}, ${p().indigo})`,
              }}
            />
          </Show>
          <Show when={indeterminate()}>
            <Box
              h="$full"
              w="$full"
              css={{
                opacity: 0.45,
                backgroundImage: `linear-gradient(90deg, ${p().skyDot}, ${p().indigo})`,
              }}
            />
          </Show>
        </Box>
        <Text
          fontSize="11px"
          fontFamily="$mono"
          fontWeight="500"
          color={p().muted}
          flexShrink={0}
          aria-live="polite"
        >
          {progressText()}
        </Text>
      </HStack>

      <Box
        w="$full"
        display="grid"
        gridTemplateColumns="repeat(auto-fit, minmax(110px, 1fr))"
        gap="10px"
      >
        <Stat
          label={t("manage.media_tasks.detail_created")}
          value={formatLocal(props.job.created_at) ?? "—"}
          palette={p()}
        />
        <Stat
          label={t("manage.media_tasks.detail_started")}
          value={formatLocal(props.job.started_at) ?? "—"}
          palette={p()}
        />
        <Stat
          label={t("manage.media_tasks.detail_finished")}
          value={formatLocal(props.job.finished_at) ?? "—"}
          palette={p()}
        />
        <Stat
          label={t("manage.media_tasks.phase")}
          value={t(phaseLabelKey(props.job.phase))}
          palette={p()}
        />
      </Box>

      <VStack w="$full" alignItems="stretch" spacing="4px" minW="0">
        <Text
          fontSize="10px"
          fontWeight="500"
          color={p().subtle}
          letterSpacing="0.04em"
          textTransform="uppercase"
        >
          {t("manage.media_tasks.detail_source")}
        </Text>
        <Text
          fontSize="11px"
          fontFamily="$mono"
          color={p().textSoft}
          title={props.job.source_path}
          css={{ wordBreak: "break-all" }}
        >
          {props.job.source_path || "—"}
        </Text>
        <Text
          fontSize="10px"
          fontWeight="500"
          color={p().subtle}
          letterSpacing="0.04em"
          textTransform="uppercase"
          mt="2px"
        >
          {t("manage.media_tasks.detail_destination")}
        </Text>
        <Text
          fontSize="11px"
          fontFamily="$mono"
          color={p().textSoft}
          title={destinationText()}
          css={{ wordBreak: "break-all" }}
        >
          {destinationText()}
        </Text>
        <Show when={props.job.source_paths?.length}>
          <Text
            fontSize="11px"
            color={p().muted}
            css={{ wordBreak: "break-all" }}
          >
            {props.job.source_paths.join(" → ")}
          </Text>
        </Show>
      </VStack>

      <Show when={errorText()}>
        <HStack
          spacing="6px"
          alignItems="flex-start"
          px="10px"
          py="6px"
          rounded="6px"
          borderWidth="1px"
          borderColor={p().roseBorderSoft}
          bgColor={p().roseDeep}
          color={p().roseText}
          fontSize="11px"
          lineHeight="1.4"
          role="alert"
        >
          <Text
            fontSize="11px"
            color="inherit"
            css={{ wordBreak: "break-word" }}
          >
            {errorText()}
          </Text>
        </HStack>
      </Show>

      <Show when={warnings().length > 0}>
        <VStack w="$full" alignItems="stretch" spacing="4px">
          <For each={warnings()}>
            {(warning) => (
              <HStack
                spacing="6px"
                alignItems="flex-start"
                color={p().amberText}
              >
                <Text
                  fontSize="11px"
                  color="inherit"
                  css={{ wordBreak: "break-word" }}
                >
                  {warningText(warning)}
                </Text>
              </HStack>
            )}
          </For>
        </VStack>
      </Show>

      <HStack w="$full" spacing="6px" flexWrap="wrap" alignItems="center">
        <Show when={isActive()}>
          <Button
            size="xs"
            colorScheme="danger"
            aria-label={t("manage.media_tasks.cancel_job", {
              name: titleText(),
            })}
            title={t("manage.media_tasks.cancel_job", {
              name: titleText(),
            })}
            onClick={() => setConfirmOpen(true)}
          >
            {t("manage.media_tasks.cancel")}
          </Button>
        </Show>
        <Box flex="1" />
        <Button
          size="xs"
          colorScheme="neutral"
          aria-label={
            props.expanded
              ? t("manage.media_tasks.hide_details")
              : t("manage.media_tasks.show_details")
          }
          title={
            props.expanded
              ? t("manage.media_tasks.hide_details")
              : t("manage.media_tasks.show_details")
          }
          aria-expanded={props.expanded}
          onClick={props.onToggleExpanded}
        >
          <Text fontSize="11px">{t("manage.media_tasks.details")}</Text>
        </Button>
      </HStack>

      <Show when={props.expanded}>
        <VStack w="$full" alignItems="stretch" spacing="10px">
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
              label={t("manage.media_tasks.detail_id")}
              value={props.job.id}
              mono
              palette={p()}
            />
            <Detail
              label={t("manage.media_tasks.detail_owner")}
              value={props.job.owner_id || "—"}
              mono
              palette={p()}
            />
            <Detail
              label={t("manage.media_tasks.detail_mode")}
              value={t(`manage.media_tasks.mode_${props.job.mode}`)}
              palette={p()}
            />
            <Detail
              label={t("manage.media_tasks.detail_created")}
              value={formatLocal(props.job.created_at) ?? "—"}
              palette={p()}
            />
            <Detail
              label={t("manage.media_tasks.detail_started")}
              value={formatLocal(props.job.started_at) ?? "—"}
              palette={p()}
            />
            <Detail
              label={t("manage.media_tasks.detail_finished")}
              value={formatLocal(props.job.finished_at) ?? "—"}
              palette={p()}
            />
            <Detail
              label={t("manage.media_tasks.detail_updated")}
              value={formatLocal(props.job.updated_at) ?? "—"}
              palette={p()}
            />
            <Detail
              label={t("manage.media_tasks.detail_source")}
              value={props.job.source_path || "—"}
              mono
              palette={p()}
            />
            <Detail
              label={t("manage.media_tasks.detail_destination")}
              value={props.job.dst_dir || "—"}
              mono
              palette={p()}
            />
            <Detail
              label={t("manage.media_tasks.detail_output")}
              value={destinationText()}
              mono
              palette={p()}
            />
            <Show when={props.job.retry_of}>
              <Detail
                label={t("manage.media_tasks.detail_retry_of")}
                value={props.job.retry_of ?? "—"}
                mono
                palette={p()}
              />
            </Show>
            <Show when={errorText()}>
              <Detail
                label={t("manage.media_tasks.detail_error")}
                value={errorText()}
                danger
                palette={p()}
              />
            </Show>
          </Box>

          <VStack w="$full" alignItems="stretch" spacing="6px">
            <Text
              fontSize="11px"
              fontWeight="600"
              letterSpacing="0.05em"
              textTransform="uppercase"
              color={p().textSoft}
            >
              {t("manage.media_tasks.outputs")}
            </Text>
            <Show
              when={outputs().length > 0}
              fallback={
                <Text fontSize="11px" color={p().muted}>
                  {t("manage.media_tasks.outputs_empty")}
                </Text>
              }
            >
              <VStack w="$full" alignItems="stretch" spacing="6px">
                <For each={outputs()}>
                  {(output) => (
                    <HStack
                      w="$full"
                      spacing="6px"
                      flexWrap="wrap"
                      alignItems="center"
                      minW="0"
                    >
                      <Show when={output.kind}>
                        <TaskPill
                          label={output.kind ?? ""}
                          tone="neutral"
                          palette={p()}
                        />
                      </Show>
                      <Text
                        flex="1"
                        minW="0"
                        fontSize="11px"
                        fontFamily="$mono"
                        color={p().textSoft}
                        title={output.path}
                        css={{ wordBreak: "break-all" }}
                      >
                        {output.path || output.name || "—"}
                      </Text>
                      <Show when={output.codec}>
                        <Text fontSize="11px" color={p().muted}>
                          {output.codec}
                        </Text>
                      </Show>
                      <Show when={output.language}>
                        <Text fontSize="11px" color={p().muted}>
                          {output.language}
                        </Text>
                      </Show>
                      <Show when={output.size !== undefined}>
                        <Text fontSize="11px" color={p().muted}>
                          {formatBytes(output.size)}
                        </Text>
                      </Show>
                    </HStack>
                  )}
                </For>
              </VStack>
            </Show>
          </VStack>

          <Show when={warnings().length > 0}>
            <VStack w="$full" alignItems="stretch" spacing="4px">
              <Text
                fontSize="11px"
                fontWeight="600"
                letterSpacing="0.05em"
                textTransform="uppercase"
                color={p().textSoft}
              >
                {t("manage.media_tasks.warnings")}
              </Text>
              <For each={warnings()}>
                {(warning) => (
                  <Text
                    fontSize="11px"
                    color={p().amberText}
                    css={{ wordBreak: "break-word" }}
                  >
                    {warningText(warning)}
                  </Text>
                )}
              </For>
            </VStack>
          </Show>

          <Show when={sourceOutcomes().length > 0}>
            <VStack w="$full" alignItems="stretch" spacing="6px">
              <Text
                fontSize="11px"
                fontWeight="600"
                letterSpacing="0.05em"
                textTransform="uppercase"
                color={p().textSoft}
              >
                {t("manage.media_tasks.source_outcomes")}
              </Text>
              <For each={sourceOutcomes()}>
                {(outcome) => (
                  <HStack w="$full" spacing="6px" alignItems="center" minW="0">
                    <Text
                      flex="1"
                      minW="0"
                      fontSize="11px"
                      fontFamily="$mono"
                      color={p().textSoft}
                      title={outcome.path}
                      css={{ wordBreak: "break-all" }}
                    >
                      {outcome.path}
                    </Text>
                    <TaskPill
                      label={outcome.outcome}
                      tone="neutral"
                      palette={p()}
                    />
                  </HStack>
                )}
              </For>
            </VStack>
          </Show>
        </VStack>
      </Show>

      <Modal opened={confirmOpen()} onClose={() => setConfirmOpen(false)}>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>
            {t("manage.media_tasks.cancel_confirm_title")}
          </ModalHeader>
          <ModalBody>
            <Text fontSize="$sm" css={{ wordBreak: "break-word" }}>
              {t("manage.media_tasks.cancel_confirm_message", {
                name: titleText(),
              })}
            </Text>
          </ModalBody>
          <ModalFooter display="flex" gap="$2">
            <Button colorScheme="neutral" onClick={() => setConfirmOpen(false)}>
              {t("manage.media_tasks.cancel")}
            </Button>
            <Button
              colorScheme="danger"
              onClick={() => {
                setConfirmOpen(false)
                props.onCancel()
              }}
            >
              {t("manage.media_tasks.confirm_cancel")}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </VStack>
  )
}

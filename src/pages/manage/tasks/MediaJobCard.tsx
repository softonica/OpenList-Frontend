import {
  Badge,
  Box,
  Button,
  Flex,
  HStack,
  Icon,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Progress,
  ProgressIndicator,
  Spacer,
  Text,
  VStack,
  useColorModeValue,
} from "@hope-ui/solid"
import type { SystemStyleObject } from "@hope-ui/solid"
import { BsChevronDown, BsFilm } from "solid-icons/bs"
import { createEffect, createSignal, For, on, Show } from "solid-js"
import { useT } from "~/hooks"
import type { MediaJobSummary } from "~/types/media"
import {
  formatBytes,
  formatPercent,
  isActiveMediaStatus,
  mediaOutputName,
  outputPath as jobOutputPath,
  phaseLabelKey,
  progressIsIndeterminate,
  statusColor,
  statusLabelKey,
} from "~/utils/mediaFormat"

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

export default function MediaJobCard(props: MediaJobCardProps) {
  const t = useT()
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

  const cardBg = useColorModeValue("$neutral1", "$neutral2")
  const tileBg = useColorModeValue("$neutral3", "$neutral4")
  const detailBg = useColorModeValue("$neutral2", "$neutral3")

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

  const subline = () =>
    `${t(statusLabelKey(props.job.status))} · ${t(
      phaseLabelKey(props.job.phase),
    )}`

  return (
    <VStack
      w="$full"
      alignItems="stretch"
      spacing="$3"
      p="$3"
      rounded="$lg"
      borderWidth="1px"
      borderColor="$neutral5"
      bg={cardBg()}
      shadow="$sm"
      minW="0"
    >
      <Flex w="$full" alignItems="flex-start" gap="$3">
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
          color={props.job.kind === "mux" ? "$accent9" : "$info9"}
        >
          <Icon as={BsFilm} boxSize="$5" />
        </Flex>
        <VStack flex="1" minW="0" alignItems="flex-start" spacing="$1">
          <Text
            w="$full"
            fontWeight="$semibold"
            title={destinationText()}
            css={ellipsis}
          >
            {titleText()}
          </Text>
          <Text fontSize="$xs" color="$neutral11" css={ellipsis}>
            {subline()}
          </Text>
          <HStack gap="$1" flexWrap="wrap">
            <Badge
              colorScheme={props.job.kind === "mux" ? "accent" : "info"}
              variant="subtle"
            >
              {t(`manage.media_tasks.kind_${props.job.kind}`)}
            </Badge>
            <Badge colorScheme="neutral" variant="subtle">
              {t(`manage.media_tasks.mode_${props.job.mode}`)}
            </Badge>
            <Badge colorScheme={statusColor(props.job.status)}>
              {t(statusLabelKey(props.job.status))}
            </Badge>
          </HStack>
        </VStack>
      </Flex>

      <HStack w="$full" spacing="$2" alignItems="center">
        <Progress
          flex="1"
          minW="0"
          w="$full"
          size="sm"
          rounded="$full"
          trackColor="$neutral4"
          indeterminate={indeterminate()}
          value={indeterminate() ? undefined : progressValue() * 100}
          aria-label={t("manage.media_tasks.progress")}
        >
          <ProgressIndicator
            color={props.job.kind === "mux" ? "$accent9" : "$info9"}
            rounded="$full"
          />
        </Progress>
        <Text
          fontSize="$xs"
          color="$neutral11"
          flexShrink={0}
          aria-live="polite"
        >
          {progressText()}
        </Text>
      </HStack>

      <Box
        w="$full"
        display="grid"
        gridTemplateColumns="repeat(auto-fit, minmax(120px, 1fr))"
        gap="$3"
      >
        <Stat
          label={t("manage.media_tasks.detail_created")}
          value={formatLocal(props.job.created_at) ?? "—"}
        />
        <Stat
          label={t("manage.media_tasks.detail_started")}
          value={formatLocal(props.job.started_at) ?? "—"}
        />
        <Stat
          label={t("manage.media_tasks.detail_finished")}
          value={formatLocal(props.job.finished_at) ?? "—"}
        />
        <Stat
          label={t("manage.media_tasks.phase")}
          value={t(phaseLabelKey(props.job.phase))}
        />
      </Box>

      <VStack w="$full" alignItems="stretch" spacing="$1" minW="0">
        <HStack spacing="$2" alignItems="flex-start" minW="0">
          <Text fontSize="$xs" color="$neutral10" flexShrink={0}>
            {t("manage.media_tasks.detail_source")}
          </Text>
          <Text
            flex="1"
            minW="0"
            fontSize="$xs"
            fontFamily="$mono"
            title={props.job.source_path}
            css={{ wordBreak: "break-all" }}
          >
            {props.job.source_path || "—"}
          </Text>
        </HStack>
        <HStack spacing="$2" alignItems="flex-start" minW="0">
          <Text fontSize="$xs" color="$neutral10" flexShrink={0}>
            {t("manage.media_tasks.detail_destination")}
          </Text>
          <Text
            flex="1"
            minW="0"
            fontSize="$xs"
            fontFamily="$mono"
            title={destinationText()}
            css={{ wordBreak: "break-all" }}
          >
            {destinationText()}
          </Text>
        </HStack>
        <Show when={props.job.source_paths?.length}>
          <Text
            fontSize="$xs"
            color="$neutral10"
            css={{ wordBreak: "break-all" }}
          >
            {props.job.source_paths.join(" → ")}
          </Text>
        </Show>
      </VStack>

      <Show when={errorText()}>
        <Text
          fontSize="$xs"
          color="$danger11"
          role="alert"
          css={{ wordBreak: "break-word" }}
        >
          {errorText()}
        </Text>
      </Show>

      <Show when={warnings().length > 0}>
        <VStack w="$full" alignItems="stretch" spacing="$1">
          <For each={warnings()}>
            {(warning) => (
              <Text
                fontSize="$xs"
                color="$warning11"
                css={{ wordBreak: "break-word" }}
              >
                {warningText(warning)}
              </Text>
            )}
          </For>
        </VStack>
      </Show>

      <HStack w="$full" spacing="$2" flexWrap="wrap" alignItems="center">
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
        <Spacer />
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
            <Text fontSize="$xs">{t("manage.media_tasks.details")}</Text>
          </HStack>
        </Button>
      </HStack>

      <Show when={props.expanded}>
        <VStack w="$full" alignItems="stretch" spacing="$3">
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
              label={t("manage.media_tasks.detail_id")}
              value={props.job.id}
              mono
            />
            <Detail
              label={t("manage.media_tasks.detail_owner")}
              value={props.job.owner_id || "—"}
              mono
            />
            <Detail
              label={t("manage.media_tasks.detail_mode")}
              value={t(`manage.media_tasks.mode_${props.job.mode}`)}
            />
            <Detail
              label={t("manage.media_tasks.detail_created")}
              value={formatLocal(props.job.created_at) ?? "—"}
            />
            <Detail
              label={t("manage.media_tasks.detail_started")}
              value={formatLocal(props.job.started_at) ?? "—"}
            />
            <Detail
              label={t("manage.media_tasks.detail_finished")}
              value={formatLocal(props.job.finished_at) ?? "—"}
            />
            <Detail
              label={t("manage.media_tasks.detail_updated")}
              value={formatLocal(props.job.updated_at) ?? "—"}
            />
            <Detail
              label={t("manage.media_tasks.detail_source")}
              value={props.job.source_path || "—"}
              mono
            />
            <Detail
              label={t("manage.media_tasks.detail_destination")}
              value={props.job.dst_dir || "—"}
              mono
            />
            <Detail
              label={t("manage.media_tasks.detail_output")}
              value={destinationText()}
              mono
            />
            <Show when={props.job.retry_of}>
              <Detail
                label={t("manage.media_tasks.detail_retry_of")}
                value={props.job.retry_of}
                mono
              />
            </Show>
            <Show when={errorText()}>
              <Detail
                label={t("manage.media_tasks.detail_error")}
                value={errorText()}
                danger
              />
            </Show>
          </Box>

          <VStack w="$full" alignItems="stretch" spacing="$1">
            <Text fontSize="$sm" fontWeight="$semibold">
              {t("manage.media_tasks.outputs")}
            </Text>
            <Show
              when={outputs().length > 0}
              fallback={
                <Text fontSize="$xs" color="$neutral11">
                  {t("manage.media_tasks.outputs_empty")}
                </Text>
              }
            >
              <VStack w="$full" alignItems="stretch" spacing="$1">
                <For each={outputs()}>
                  {(output) => (
                    <HStack
                      w="$full"
                      spacing="$2"
                      flexWrap="wrap"
                      alignItems="center"
                      minW="0"
                    >
                      <Show when={output.kind}>
                        <Badge colorScheme="neutral" variant="subtle">
                          {output.kind}
                        </Badge>
                      </Show>
                      <Text
                        flex="1"
                        minW="0"
                        fontSize="$xs"
                        fontFamily="$mono"
                        title={output.path}
                        css={{ wordBreak: "break-all" }}
                      >
                        {output.path || output.name || "—"}
                      </Text>
                      <Show when={output.codec}>
                        <Text fontSize="$xs" color="$neutral11">
                          {output.codec}
                        </Text>
                      </Show>
                      <Show when={output.language}>
                        <Text fontSize="$xs" color="$neutral11">
                          {output.language}
                        </Text>
                      </Show>
                      <Show when={output.size !== undefined}>
                        <Text fontSize="$xs" color="$neutral11">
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
            <VStack w="$full" alignItems="stretch" spacing="$1">
              <Text fontSize="$sm" fontWeight="$semibold">
                {t("manage.media_tasks.warnings")}
              </Text>
              <For each={warnings()}>
                {(warning) => (
                  <Text
                    fontSize="$xs"
                    color="$warning11"
                    css={{ wordBreak: "break-word" }}
                  >
                    {warningText(warning)}
                  </Text>
                )}
              </For>
            </VStack>
          </Show>

          <Show when={sourceOutcomes().length > 0}>
            <VStack w="$full" alignItems="stretch" spacing="$1">
              <Text fontSize="$sm" fontWeight="$semibold">
                {t("manage.media_tasks.source_outcomes")}
              </Text>
              <For each={sourceOutcomes()}>
                {(outcome) => (
                  <HStack w="$full" spacing="$2" alignItems="center" minW="0">
                    <Text
                      flex="1"
                      minW="0"
                      fontSize="$xs"
                      fontFamily="$mono"
                      title={outcome.path}
                      css={{ wordBreak: "break-all" }}
                    >
                      {outcome.path}
                    </Text>
                    <Badge colorScheme="neutral" variant="subtle">
                      {outcome.outcome}
                    </Badge>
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
          <ModalCloseButton aria-label={t("manage.media_tasks.cancel")} />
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

import { Box, Button, Checkbox, HStack, Text, VStack } from "@hope-ui/solid"
import { createSignal, For, Show } from "solid-js"
import type { JSX } from "solid-js"
import { useT, useFetch } from "~/hooks"
import { PEmptyResp } from "~/types"
import { handleResp, notify, r } from "~/utils"
import { TaskAttribute, TaskLocalSetter, TasksProps } from "./Tasks"
import { me } from "~/store"
import { statusBorderColor, TaskPill } from "./taskUi"
import type { BadgeTone, Palette } from "./taskUi"

enum TaskStateEnum {
  Pending,
  Running,
  Succeeded,
  Canceling,
  Canceled,
  Errored,
  Failing,
  Failed,
  WaitingRetry,
  BeforeRetry,
}

const taskTone = (state: number): BadgeTone => {
  switch (state) {
    case TaskStateEnum.Running:
      return "indigo"
    case TaskStateEnum.Succeeded:
      return "emerald"
    case TaskStateEnum.Canceled:
      return "neutral"
    case TaskStateEnum.Errored:
    case TaskStateEnum.Failing:
    case TaskStateEnum.Failed:
      return "rose"
    case TaskStateEnum.Pending:
    case TaskStateEnum.Canceling:
    case TaskStateEnum.WaitingRetry:
    case TaskStateEnum.BeforeRetry:
      return "amber"
    default:
      return "neutral"
  }
}

const creatorTone = (role: number): BadgeTone => {
  switch (role) {
    case 2:
      return "indigo"
    case 0:
      return "sky"
    default:
      return "neutral"
  }
}

const TaskDetail = (props: {
  label: string
  value: JSX.Element
  palette: Palette
  danger?: boolean
}) => (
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
    <Box
      fontSize="11px"
      color={props.danger ? props.palette.roseText : props.palette.textSoft}
      css={{
        wordBreak: "break-all",
        "& a": {
          color: props.palette.skyText,
          textDecoration: "underline",
        },
        "& p": { margin: 0 },
      }}
    >
      {props.value}
    </Box>
  </VStack>
)

export interface TaskLocal {
  selected: boolean
  expanded: boolean
}

const toTimeNumber = (n: number) => {
  return Math.floor(n).toString().padStart(2, "0")
}

const getTimeStr = (millisecond: number) => {
  const sec = (millisecond / 1000) % 60
  const min = (millisecond / 1000 / 60) % 60
  const hour = millisecond / 1000 / 3600
  return `${toTimeNumber(hour)}:${toTimeNumber(min)}:${toTimeNumber(sec)}`
}

export const Task = (
  props: TaskAttribute & TasksProps & TaskLocalSetter & { palette: Palette },
) => {
  const t = useT()
  const p = () => props.palette
  const operateName = props.done === "undone" ? "cancel" : "delete"
  const canRetry =
    props.done === "done" &&
    (props.state === TaskStateEnum.Failed ||
      props.state === TaskStateEnum.Canceled)
  const [operateLoading, operate] = useFetch((): PEmptyResp =>
    r.post(`/task/${props.type}/${operateName}?tid=${props.id}`),
  )
  const [retryLoading, retry] = useFetch((): PEmptyResp =>
    r.post(`/task/${props.type}/retry?tid=${props.id}`),
  )
  const [deleted, setDeleted] = createSignal(false)
  const matches: RegExpMatchArray | null = props.name.match(
    props.nameAnalyzer.regex,
  )
  const title =
    matches === null ? props.name : props.nameAnalyzer.title(matches)
  const startTime =
    props.start_time === null ? -1 : new Date(props.start_time).getTime()
  const endTime =
    props.end_time === null
      ? new Date().getTime()
      : new Date(props.end_time).getTime()
  let speedText = "-"
  const parseSpeedText = (timeDelta: number, lengthDelta: number) => {
    let delta = lengthDelta / timeDelta
    const units = ["B/s", "KiB/s", "MiB/s", "GiB/s", "TiB/s", "PiB/s", "EiB/s"]
    const k = 1024
    let unit_i = 0
    while (unit_i < units.length - 1 && delta >= k) {
      delta /= k
      unit_i++
    }
    return `${delta.toFixed(2)} ${units[unit_i]}`
  }
  if (props.done) {
    if (
      props.start_time !== props.end_time &&
      props.progress > 0 &&
      startTime !== -1
    ) {
      const timeDelta = (endTime - startTime) / 1000
      const lengthDelta = (props.total_bytes * props.progress) / 100
      speedText = parseSpeedText(timeDelta, lengthDelta)
    }
  } else if (
    props.prevProgress !== undefined &&
    props.prevFetchTime !== undefined
  ) {
    const timeDelta = (props.curFetchTime - props.prevFetchTime) / 1000
    const lengthDelta =
      ((props.progress - props.prevProgress) * props.total_bytes) / 100
    speedText = parseSpeedText(timeDelta, lengthDelta)
  }
  return (
    <Show when={!deleted()}>
      <VStack
        w="$full"
        minW="0"
        alignItems="stretch"
        spacing="0"
        p="10px"
        rounded="8px"
        borderWidth="1px"
        borderColor={
          props.local.selected
            ? p().indigo
            : statusBorderColor(taskTone(props.state), p())
        }
        bgColor={props.local.selected ? p().indigoBg : p().panel}
        title={t(`tasks.state.${props.state}`)}
      >
        <HStack w="$full" alignItems="flex-start" gap="8px" minW="0">
          <Box pt="2px" flexShrink={0}>
            <Checkbox
              aria-label={t("tasks.select_task", { name: title })}
              checked={props.local.selected}
              on:click={(e: MouseEvent) => {
                e.stopPropagation()
              }}
              onChange={(e: any) => {
                props.setLocal({
                  selected: e.target.checked as boolean,
                  expanded: props.local.expanded,
                })
              }}
            />
          </Box>
          <VStack flex="1" minW="0" alignItems="stretch" spacing="6px">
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
                <Show when={me().role === 2 && props.creator_role >= 0}>
                  <TaskPill
                    label={props.creator}
                    tone={creatorTone(props.creator_role)}
                    palette={p()}
                  />
                </Show>
              </HStack>
              <HStack
                spacing="6px"
                alignItems="center"
                flexWrap="wrap"
                flexShrink={0}
              >
                <Show when={props.canRetry && canRetry}>
                  <Button
                    size="xs"
                    colorScheme="accent"
                    loading={retryLoading()}
                    onClick={async () => {
                      const resp = await retry()
                      handleResp(resp, () => {
                        notify.info(t("tasks.retry"))
                        setDeleted(true)
                      })
                    }}
                  >
                    {t(`tasks.retry`)}
                  </Button>
                </Show>
                <Button
                  size="xs"
                  colorScheme="danger"
                  loading={operateLoading()}
                  onClick={async () => {
                    const resp = await operate()
                    handleResp(resp, () => {
                      notify.success(t("global.delete_success"))
                      setDeleted(true)
                    })
                  }}
                >
                  {t(`global.${operateName}`)}
                </Button>
                <Button
                  size="xs"
                  colorScheme="neutral"
                  aria-label={
                    props.local.expanded
                      ? t("tasks.hide_details")
                      : t("tasks.show_details")
                  }
                  title={
                    props.local.expanded
                      ? t("tasks.hide_details")
                      : t("tasks.show_details")
                  }
                  onClick={() => {
                    props.setLocal({
                      selected: props.local.selected,
                      expanded: !props.local.expanded,
                    })
                  }}
                >
                  <Text fontSize="11px">{t("tasks.details")}</Text>
                </Button>
              </HStack>
            </HStack>

            <Text
              fontSize="12px"
              fontWeight="500"
              lineHeight="1.4"
              color={p().text}
              title={title}
              css={{ wordBreak: "break-all" }}
            >
              {title}
            </Text>

            <HStack spacing="10px" alignItems="center" minW="0">
              <Box
                flex="1"
                h="6px"
                rounded="$full"
                bgColor={p().border}
                overflow="hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(props.progress)}
              >
                <Box
                  h="$full"
                  rounded="$full"
                  css={{
                    width: `${Math.max(0, Math.min(100, props.progress))}%`,
                    backgroundImage: `linear-gradient(90deg, ${p().skyDot}, ${p().indigo})`,
                  }}
                />
              </Box>
              <Text
                fontSize="11px"
                fontFamily="$mono"
                fontWeight="500"
                color={p().muted}
                flexShrink={0}
              >
                {Math.round(props.progress)}%
              </Text>
              <Text
                fontSize="11px"
                fontFamily="$mono"
                color={p().muted}
                flexShrink={0}
              >
                {speedText}
              </Text>
            </HStack>
          </VStack>
        </HStack>

        <Show when={props.local.expanded}>
          <Box
            w="$full"
            mt="8px"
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
            <Show when={startTime !== -1}>
              <TaskDetail
                label={t(`tasks.attr.time_elapsed`)}
                value={getTimeStr(endTime - startTime)}
                palette={p()}
              />
            </Show>
            <Show when={matches !== null}>
              <For each={Object.entries(props.nameAnalyzer.attrs)}>
                {(entry) => {
                  const value = entry[1](matches as RegExpMatchArray)
                  return value === undefined ? null : (
                    <Show when={value !== undefined}>
                      <TaskDetail
                        label={entry[0]}
                        value={value}
                        palette={p()}
                      />
                    </Show>
                  )
                }}
              </For>
            </Show>
            <Show when={props.error}>
              <TaskDetail
                label={t(`tasks.attr.err`)}
                value={props.error}
                palette={p()}
                danger
              />
            </Show>
          </Box>
        </Show>
      </VStack>
    </Show>
  )
}

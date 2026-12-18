import {
  Box,
  Button,
  Checkbox,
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
  JSX,
  on,
  onCleanup,
  Show,
} from "solid-js"
import { Paginator } from "~/components"
import { useFetch, useT } from "~/hooks"
import { PEmptyResp, PResp, TaskInfo } from "~/types"
import { handleResp, notify, r } from "~/utils"
import { Task, TaskLocal } from "./Task"
import {
  TaskButtonRow,
  TaskCard,
  TaskSectionTitle,
  TaskToolbar,
  useTaskPalette,
} from "./taskUi"
import { me } from "~/store"
import { sortActiveTasks } from "~/utils/taskOrder"

export interface TaskNameAnalyzer {
  regex: RegExp
  title: (matches: RegExpMatchArray) => string
  attrs: { [attr: string]: (matches: RegExpMatchArray) => JSX.Element }
}

export interface TasksProps {
  type: string
  done: string
  nameAnalyzer: TaskNameAnalyzer
  canRetry?: boolean
  /** Called by the Running section when the set of active task ids changes. */
  onTasksChanged?: () => void
  /** Ticked by TypeTasks to ask the Completed section to refresh. */
  refreshTrigger?: () => number
}

export interface TaskViewAttribute {
  curFetchTime: number
  prevFetchTime?: number
  prevProgress?: number
}

export interface TaskLocalContainer {
  local: TaskLocal
}

export interface TaskLocalSetter {
  setLocal: (l: TaskLocal) => void
}

export type TaskAttribute = TaskInfo & TaskViewAttribute & TaskLocalContainer

const taskIdSignature = (tasks: { id: string }[]) =>
  tasks
    .map((task) => task.id)
    .sort()
    .join("|")

export const Tasks = (props: TasksProps) => {
  const t = useT()
  const p = useTaskPalette()
  const [loading, get] = useFetch((): PResp<TaskInfo[]> =>
    r.get(`/task/${props.type}/${props.done}`),
  )
  const [tasks, setTasks] = createSignal<TaskAttribute[]>([])
  let hasLoaded = false
  let pendingAutoRefresh = false
  const refresh = async () => {
    const resp = await get()
    handleResp(resp, (data) => {
      const prevSignature = taskIdSignature(tasks())
      const fetchTime = new Date().getTime()
      const curFetchTimeMap: Record<string, number> = {}
      const prevFetchTimeMap: Record<string, number | undefined> = {}
      const curProgressMap: Record<string, number> = {}
      const prevProgressMap: Record<string, number | undefined> = {}
      const taskLocalMap: Record<string, TaskLocal> = {}
      for (const task of tasks()) {
        curFetchTimeMap[task.id] = task.curFetchTime
        prevFetchTimeMap[task.id] = task.prevFetchTime
        curProgressMap[task.id] = task.progress
        prevProgressMap[task.id] = task.prevProgress
        taskLocalMap[task.id] = task.local
      }
      setTasks(
        sortActiveTasks(
          data?.map((task) => {
            let prevFetchTime: number | undefined
            let prevProgress: number | undefined
            if (task.progress === curProgressMap[task.id]) {
              prevFetchTime = prevFetchTimeMap[task.id] // may be undefined
              prevProgress = prevProgressMap[task.id] // may be undefined
            } else {
              prevFetchTime = curFetchTimeMap[task.id]
              prevProgress = curProgressMap[task.id]
            }
            const taskLocal = taskLocalMap[task.id] ?? {
              selected: false,
              expanded: false,
            }
            return {
              ...task,
              curFetchTime: fetchTime,
              prevFetchTime: prevFetchTime,
              prevProgress: prevProgress,
              local: taskLocal,
            }
          }) ?? [],
        ),
      )
      const nextSignature = taskIdSignature(tasks())
      if (hasLoaded && nextSignature !== prevSignature) {
        props.onTasksChanged?.()
      }
      hasLoaded = true
    })
    if (pendingAutoRefresh) {
      pendingAutoRefresh = false
      void refresh()
    }
  }
  refresh()
  if (props.done === "undone") {
    const interval = setInterval(refresh, 2000)
    onCleanup(() => clearInterval(interval))
  }
  createEffect(
    on(
      () => props.refreshTrigger?.(),
      () => {
        if (loading()) {
          pendingAutoRefresh = true
          return
        }
        void refresh()
      },
      { defer: true },
    ),
  )
  const [clearDoneLoading, clearDone] = useFetch((): PEmptyResp =>
    r.post(`/task/${props.type}/clear_done`),
  )
  const [clearSucceededLoading, clearSucceeded] = useFetch((): PEmptyResp =>
    r.post(`/task/${props.type}/clear_succeeded`),
  )
  const [retryFailedLoading, retryFailed] = useFetch((): PEmptyResp =>
    r.post(`/task/${props.type}/retry_failed`),
  )
  const [regexFilterValue, setRegexFilterValue] = createSignal("")
  const [regexFilter, setRegexFilter] = createSignal(new RegExp(""))
  const [regexCompileFailed, setRegexCompileFailed] = createSignal(false)
  createEffect(() => {
    try {
      setRegexFilter(new RegExp(regexFilterValue()))
      setRegexCompileFailed(false)
    } catch (_) {
      setRegexCompileFailed(true)
    }
  })
  const taskFilter = createMemo(() => {
    const regex = regexFilter()
    const mine = me().role !== 2
    return (task: TaskInfo): boolean =>
      regex.test(task.name) && (!mine || task.creator === me().username)
  })
  const filteredTask = createMemo(() => {
    return tasks().filter(taskFilter())
  })
  const allSelected = createMemo(() =>
    filteredTask()
      .map((task) => task.local.selected)
      .every(Boolean),
  )
  const isIndeterminate = createMemo(
    () =>
      filteredTask()
        .map((task) => task.local.selected)
        .some(Boolean) && !allSelected(),
  )
  const selectAll = (v: boolean) => {
    const matches = taskFilter()
    setTasks(
      tasks().map((task) =>
        matches(task)
          ? { ...task, local: { ...task.local, selected: v } }
          : task,
      ),
    )
  }
  const allExpanded = createMemo(() =>
    filteredTask()
      .map((task) => task.local.expanded)
      .every(Boolean),
  )
  const expandAll = (v: boolean) => {
    const matches = taskFilter()
    setTasks(
      tasks().map((task) =>
        matches(task)
          ? { ...task, local: { ...task.local, expanded: v } }
          : task,
      ),
    )
  }
  const getSelectedId = () =>
    filteredTask()
      .filter((task) => task.local.selected)
      .map((task) => task.id)
  const [retrySelectedLoading, retrySelected] = useFetch((): PEmptyResp =>
    r.post(`/task/${props.type}/retry_some`, getSelectedId()),
  )
  const [operateSelectedLoading, operateSelected] = useFetch((): PEmptyResp =>
    r.post(`/task/${props.type}/${operateName}_some`, getSelectedId()),
  )
  const notifyIndividualError = (msg: Record<string, string>) => {
    Object.entries(msg).forEach(([key, value]) => {
      notify.error(`${key}: ${value}`)
    })
  }
  const [page, setPage] = createSignal(1)
  const pageSize = 20
  const operateName = props.done === "undone" ? "cancel" : "delete"
  const curTasks = createMemo(() => {
    const start = (page() - 1) * pageSize
    const end = start + pageSize
    return filteredTask().slice(start, end)
  })
  const getLocalSetter = (id: string) => {
    return (l: TaskLocal) =>
      setTasks(tasks().map((t) => (t.id === id ? { ...t, local: l } : t)))
  }
  return (
    <TaskCard>
      <TaskSectionTitle label={t(`tasks.${props.done}`)} />
      <TaskToolbar>
        <TaskButtonRow>
          <Box px="4px" title={t("tasks.select_all")}>
            <Checkbox
              aria-label={t("tasks.select_all")}
              disabled={filteredTask().length === 0}
              checked={allSelected()}
              indeterminate={isIndeterminate()}
              onChange={(e: any) => selectAll(e.target.checked as boolean)}
            />
          </Box>
          <Button
            size="sm"
            colorScheme="neutral"
            disabled={filteredTask().length === 0}
            onClick={() => expandAll(!allExpanded())}
          >
            {allExpanded() ? t(`tasks.fold_all`) : t(`tasks.expand_all`)}
          </Button>
          <Show when={props.done === "done"}>
            <Button
              size="sm"
              colorScheme="accent"
              loading={loading()}
              onClick={refresh}
            >
              {t(`global.refresh`)}
            </Button>
            <Show when={props.type !== "seed_save"}>
              <Button
                size="sm"
                colorScheme="neutral"
                loading={retryFailedLoading()}
                onClick={async () => {
                  const resp = await retryFailed()
                  handleResp(resp, () => refresh())
                }}
              >
                {t(`tasks.retry_failed`)}
              </Button>
            </Show>
            <Button
              size="sm"
              colorScheme="danger"
              variant="outline"
              loading={clearDoneLoading()}
              onClick={async () => {
                const resp = await clearDone()
                handleResp(resp, () => refresh())
              }}
            >
              {t(`global.clear`)}
            </Button>
            <Button
              size="sm"
              colorScheme="neutral"
              variant="outline"
              loading={clearSucceededLoading()}
              onClick={async () => {
                const resp = await clearSucceeded()
                handleResp(resp, () => refresh())
              }}
            >
              {t(`tasks.clear_succeeded`)}
            </Button>
          </Show>
          <Show when={props.canRetry}>
            <Button
              size="sm"
              colorScheme="accent"
              loading={retrySelectedLoading()}
              onClick={async () => {
                const resp = await retrySelected()
                handleResp(resp, (data) => {
                  notifyIndividualError(data)
                  refresh()
                })
              }}
            >
              {t(`tasks.retry_selected`)}
            </Button>
          </Show>
          <Button
            size="sm"
            colorScheme={props.done === "undone" ? "warning" : "danger"}
            loading={operateSelectedLoading()}
            onClick={async () => {
              const resp = await operateSelected()
              handleResp(resp, (data) => {
                notifyIndividualError(data)
                refresh()
              })
            }}
          >
            {t(`tasks.${operateName}_selected`)}
          </Button>
        </TaskButtonRow>
        <Box ml={{ "@sm": "auto" }} w={{ "@initial": "$full", "@sm": "auto" }}>
          <Input
            aria-label={t(`tasks.filter`)}
            width={{ "@initial": "$full", "@sm": "160px" }}
            placeholder={t(`tasks.filter`)}
            value={regexFilterValue()}
            onInput={(e: any) => setRegexFilterValue(e.target.value as string)}
            invalid={regexCompileFailed()}
          />
        </Box>
      </TaskToolbar>
      <Show
        when={curTasks().length > 0}
        fallback={
          <Text fontSize="12px" color={p().muted} p="2px">
            {t(`tasks.empty`)}
          </Text>
        }
      >
        <VStack w="$full" alignItems="stretch" spacing="8px">
          <For each={curTasks()}>
            {(task) => (
              <Task
                {...task}
                {...props}
                palette={p()}
                setLocal={getLocalSetter(task.id)}
              />
            )}
          </For>
        </VStack>
      </Show>
      <Paginator
        total={filteredTask().length}
        defaultPageSize={pageSize}
        onChange={(page) => {
          setPage(page)
        }}
      />
    </TaskCard>
  )
}

export const TypeTasks = (props: {
  type: string
  nameAnalyzer: TaskNameAnalyzer
  canRetry?: boolean
  label?: string
}) => {
  const [doneRefreshKey, setDoneRefreshKey] = createSignal(0)
  const triggerDoneRefresh = () => setDoneRefreshKey((n) => n + 1)
  return (
    <VStack w="$full" alignItems="stretch" spacing="10px">
      <Show when={props.label}>
        <TaskSectionTitle label={props.label as string} />
      </Show>
      <For each={["undone", "done"]}>
        {(done) => (
          <Tasks
            type={props.type}
            done={done}
            canRetry={props.canRetry}
            nameAnalyzer={props.nameAnalyzer}
            onTasksChanged={done === "undone" ? triggerDoneRefresh : undefined}
            refreshTrigger={
              done === "done" ? () => doneRefreshKey() : undefined
            }
          />
        )}
      </For>
    </VStack>
  )
}

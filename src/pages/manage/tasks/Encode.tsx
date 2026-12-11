import {
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  Heading,
  HStack,
  Input,
  Spacer,
  Text,
  VStack,
} from "@hope-ui/solid"
import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js"
import { createStore, reconcile } from "solid-js/store"
import { Paginator, SelectWrapper } from "~/components"
import { useFetch, useManageTitle, useT } from "~/hooks"
import type { EncodeJob, EncodeOverview, EncodeStatus } from "~/types/encode"
import { UserMethods, formatDuration, PEmptyResp, PResp } from "~/types"
import { handleResp, notify, r } from "~/utils"
import { me } from "~/store"
import { orderJobIds } from "~/utils/encodeFormat"
import EncodeJobCard from "./EncodeJobCard"

const activeStatuses: EncodeStatus[] = [
  "pending",
  "downloading",
  "encoding",
  "paused",
  "uploading",
]
const isActive = (status: EncodeStatus) => activeStatuses.includes(status)

const activePageSize = 10
const finishedPageSize = 20

type ActiveSort = "active" | "newest"
type SortKey = "created_at" | "status" | "progress"

const statusColor = (
  status: EncodeStatus,
): "neutral" | "info" | "warning" | "success" | "danger" => {
  switch (status) {
    case "pending":
      return "neutral"
    case "downloading":
    case "uploading":
      return "info"
    case "encoding":
      return "warning"
    case "done":
      return "success"
    case "failed":
    case "cancelled":
      return "danger"
    default:
      return "neutral"
  }
}

const outputPath = (job: EncodeJob) =>
  job.output_path || [job.dst_dir, job.dst_name].filter(Boolean).join("/")
const pathText = (value?: string) => value || "-"

const headerProps = {
  fontWeight: "bold",
  fontSize: "$sm",
  color: "$neutral11",
}

const cellProps = {
  fontSize: "$sm",
  css: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
}

const slotColor = (status?: EncodeStatus) => {
  switch (status) {
    case "encoding":
      return "$accent9"
    case "paused":
      return "$warning9"
    case "downloading":
    case "uploading":
      return "$info9"
    default:
      return "transparent"
  }
}

interface FinishedSectionProps {
  jobs: () => EncodeJob[]
  selected: () => Set<string>
  expanded: () => Set<string>
  sortKey: () => SortKey
  sortReverse: () => boolean
  onSort: (key: SortKey) => void
  onToggleSelected: (id: string, value: boolean) => void
  onToggleExpanded: (id: string) => void
  onRefresh: () => void
  refreshLoading: () => boolean
  onDeleteSelected: (ids: string[]) => void
  deleteSelectedLoading: () => boolean
  onDeleteOne: (id: string) => void
  deleteLoading: () => boolean
  onClearFinished: () => void
  clearLoading: () => boolean
  adminControls?: boolean
}

const FinishedJobsSection = (props: FinishedSectionProps) => {
  const t = useT()
  const [filterValue, setFilterValue] = createSignal("")
  const [filter, setFilter] = createSignal(new RegExp(""))
  const [filterFailed, setFilterFailed] = createSignal(false)
  createEffect(() => {
    try {
      setFilter(new RegExp(filterValue()))
      setFilterFailed(false)
    } catch (_) {
      setFilterFailed(true)
    }
  })
  const [page, setPage] = createSignal(1)

  const filtered = createMemo(() => {
    const re = filter()
    return props
      .jobs()
      .filter((job) =>
        re.test(
          `${job.id} ${job.status} ${job.source_path} ${outputPath(job)}`,
        ),
      )
  })
  const paged = createMemo(() => {
    const start = (page() - 1) * finishedPageSize
    return filtered().slice(start, start + finishedPageSize)
  })
  const selectedInSection = createMemo(() =>
    filtered().filter((job) => props.selected().has(job.id)),
  )
  const allSelected = createMemo(
    () =>
      filtered().length > 0 &&
      filtered().every((job) => props.selected().has(job.id)),
  )
  const isIndeterminate = createMemo(
    () =>
      filtered().some((job) => props.selected().has(job.id)) && !allSelected(),
  )
  const allExpanded = createMemo(
    () =>
      filtered().length > 0 &&
      filtered().every((job) => props.expanded().has(job.id)),
  )

  const selectAll = (value: boolean) => {
    for (const job of filtered()) {
      props.onToggleSelected(job.id, value)
    }
  }

  const sortHeaderProps = (key: SortKey) => ({
    cursor: "pointer",
    onClick: () => props.onSort(key),
    title: props.sortKey() === key ? (props.sortReverse() ? "↓" : "↑") : "",
  })

  return (
    <VStack w="$full" alignItems="start" spacing="$2">
      <Heading size="lg">{t("manage.encode_admin.finished_jobs")}</Heading>
      <HStack gap="$2" flexWrap="wrap">
        <Button
          colorScheme="accent"
          loading={props.refreshLoading()}
          onClick={() => props.onRefresh()}
        >
          {t("global.refresh")}
        </Button>
        <Show when={props.adminControls !== false}>
          <Button
            colorScheme="danger"
            loading={props.clearLoading()}
            disabled={filtered().length === 0}
            onClick={() => props.onClearFinished()}
          >
            {t("manage.encode_admin.clear_finished")}
          </Button>
        </Show>
        <Show when={props.adminControls !== false}>
          <Button
            colorScheme="warning"
            loading={props.deleteSelectedLoading()}
            disabled={selectedInSection().length === 0}
            onClick={() =>
              props.onDeleteSelected(selectedInSection().map((job) => job.id))
            }
          >
            {t("tasks.delete_selected")}
          </Button>
        </Show>
        <Input
          width="auto"
          placeholder={t("tasks.filter")}
          value={filterValue()}
          onInput={(e: any) => setFilterValue(e.target.value as string)}
          invalid={filterFailed()}
        />
      </HStack>
      <VStack
        w={{ "@initial": "1200px", "@lg": "$full" }}
        overflowX="auto"
        shadow="$md"
        rounded="$lg"
        spacing="$1"
        p="$1"
      >
        <HStack class="title" w="$full" minW="1280px" spacing="$2" p="$2">
          <Show when={props.adminControls !== false}>
            <HStack w="2rem">
              <Checkbox
                disabled={filtered().length === 0}
                checked={allSelected()}
                indeterminate={isIndeterminate()}
                onChange={(e: any) => selectAll(e.target.checked as boolean)}
              />
            </HStack>
          </Show>
          <Text w="7rem" {...headerProps} {...sortHeaderProps("status")}>
            {t("manage.encode_admin.status")}
          </Text>
          <Text flex="1" {...headerProps}>
            {t("manage.encode_admin.source")}
          </Text>
          <Text flex="1" {...headerProps}>
            {t("manage.encode_admin.output")}
          </Text>
          <Text w="7rem" {...headerProps} {...sortHeaderProps("progress")}>
            {t("manage.encode_admin.progress")}
          </Text>
          <Text w="10rem" {...headerProps}>
            {t("manage.encode_admin.speed")}
          </Text>
          <Text w="12rem" {...headerProps}>
            {t("manage.encode_admin.error")}
          </Text>
          <Flex w="11rem" gap="$2">
            <Spacer />
            <Text {...headerProps}>{t("manage.encode_admin.actions")}</Text>
            <Button
              size="xs"
              colorScheme="neutral"
              disabled={filtered().length === 0}
              onClick={() => {
                const target = !allExpanded()
                for (const job of filtered()) {
                  if (props.expanded().has(job.id) !== target) {
                    props.onToggleExpanded(job.id)
                  }
                }
              }}
            >
              {allExpanded() ? t("tasks.fold_all") : t("tasks.expand_all")}
            </Button>
          </Flex>
        </HStack>
        <For each={paged()}>
          {(job) => (
            <VStack w="$full" minW="1280px" spacing="$1">
              <HStack
                w="$full"
                spacing="$2"
                alignItems="center"
                borderTopWidth="1px"
                borderColor="$neutral4"
                p="$2"
              >
                <Show when={props.adminControls !== false}>
                  <HStack w="2rem">
                    <Checkbox
                      checked={props.selected().has(job.id)}
                      onChange={(e: any) =>
                        props.onToggleSelected(
                          job.id,
                          e.target.checked as boolean,
                        )
                      }
                    />
                  </HStack>
                </Show>
                <HStack w="7rem">
                  <Badge colorScheme={statusColor(job.status)}>
                    {job.status}
                  </Badge>
                </HStack>
                <Text flex="1" title={pathText(job.source_path)} {...cellProps}>
                  {pathText(job.source_path)}
                </Text>
                <Text flex="1" title={pathText(outputPath(job))} {...cellProps}>
                  {pathText(outputPath(job))}
                </Text>
                <Text w="7rem" {...cellProps}>
                  {Math.round((job.progress ?? 0) * 100)}%
                </Text>
                <Text w="10rem" {...cellProps}>
                  {job.speed || "-"}
                  {job.eta > 0 ? ` · ${formatDuration(job.eta)}` : ""}
                </Text>
                <Text
                  w="12rem"
                  color={job.error || job.error_code ? "$danger11" : undefined}
                  title={job.error || job.error_code || ""}
                  {...cellProps}
                >
                  {pathText(job.error || job.error_code)}
                </Text>
                <Flex w="11rem" gap="$2" justifyContent="flex-end">
                  <Button
                    size="xs"
                    colorScheme="neutral"
                    onClick={() => props.onToggleExpanded(job.id)}
                  >
                    {t("manage.encode_admin.details")}
                  </Button>
                  <Show when={props.adminControls !== false}>
                    <Button
                      size="xs"
                      colorScheme="danger"
                      loading={props.deleteLoading()}
                      onClick={() => props.onDeleteOne(job.id)}
                    >
                      {t("manage.encode_admin.delete")}
                    </Button>
                  </Show>
                </Flex>
              </HStack>
              <Show when={props.expanded().has(job.id)}>
                <VStack
                  w="$full"
                  alignItems="start"
                  spacing="0"
                  px="$2"
                  pb="$2"
                >
                  <Text fontSize="$xs" color="$neutral11" fontFamily="$mono">
                    ID: {job.id}
                    {job.owner_id ? ` · owner: ${job.owner_id}` : ""}
                  </Text>
                  <Text fontSize="$xs" color="$neutral11">
                    {job.created_at}
                    {job.started_at ? ` → ${job.started_at}` : ""}
                    {job.finished_at ? ` → ${job.finished_at}` : ""}
                  </Text>
                  <Show when={job.error_code}>
                    <Text fontSize="$xs" color="$danger11">
                      {job.error_code}: {job.error || ""}
                    </Text>
                  </Show>
                </VStack>
              </Show>
            </VStack>
          )}
        </For>
        <Show when={filtered().length === 0}>
          <Text color="$neutral11" p="$2">
            {t("manage.encode_admin.empty")}
          </Text>
        </Show>
      </VStack>
      <Paginator
        total={filtered().length}
        defaultPageSize={finishedPageSize}
        onChange={(p) => {
          setPage(p)
        }}
      />
    </VStack>
  )
}

const Encode = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.encode_jobs")
  const isAdmin = () => UserMethods.is_admin(me())

  const slotLabel = (status?: EncodeStatus) => {
    switch (status) {
      case "encoding":
        return t("manage.encode_admin.status_encoding")
      case "paused":
        return t("manage.encode_admin.status_paused")
      case "downloading":
        return t("manage.encode_admin.status_downloading")
      case "uploading":
        return t("manage.encode_admin.status_uploading")
      default:
        return t("manage.encode_admin.slot_free")
    }
  }

  const [loading, getJobs] = useFetch((): PResp<EncodeJob[]> =>
    r.get(isAdmin() ? "/admin/encode/jobs" : "/fs/encode/jobs"),
  )
  const [, getOverview] = useFetch((): PResp<EncodeOverview> =>
    r.get("/admin/encode/overview"),
  )

  const [jobs, setJobs] = createStore<Record<string, EncodeJob>>({})
  const [order, setOrder] = createSignal<string[]>([])
  const [overview, setOverview] = createSignal<EncodeOverview | null>(null)
  const [selected, setSelected] = createSignal<Set<string>>(new Set())
  const [expanded, setExpanded] = createSignal<Set<string>>(new Set())
  const [activeSort, setActiveSort] = createSignal<ActiveSort>("active")
  const [sortKey, setSortKey] = createSignal<SortKey>("created_at")
  const [sortReverse, setSortReverse] = createSignal(false)
  const [activePage, setActivePage] = createSignal(1)
  const [bulkLoading, setBulkLoading] = createSignal(false)
  // One warning per job when the server had to fall back from NVENC to CPU.
  const fallbackWarned = new Set<string>()

  let resetActivePaginator: (() => void) | undefined
  const resetActivePage = () => {
    resetActivePaginator?.()
    setActivePage(1)
  }

  let refreshing = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false
  let hasActiveJobs = true

  const refresh = async (): Promise<{ ok: boolean; activeCount: number }> => {
    // Start both requests together; overview never blocks the job list.
    // Non-admin never calls overview; it stays null and counts fall back to
    // the job list (handled by fallbackCounts).
    const overviewTask = isAdmin()
      ? getOverview().then((overviewResp) => {
          handleResp(
            overviewResp,
            (data) => setOverview(data ?? null),
            () => setOverview(null),
            true,
            false,
          )
        })
      : Promise.resolve()
    void overviewTask.catch(() => setOverview(null))
    let ok = false
    let activeCount = 0
    try {
      const jobsResp = await getJobs()
      handleResp(jobsResp, (data) => {
        const incoming = data ?? []
        const ids = new Set(incoming.map((job) => job.id))
        const next: Record<string, EncodeJob> = {}
        for (const job of incoming) {
          next[job.id] = job
        }
        setJobs(reconcile(next))
        for (const job of incoming) {
          if (
            job.encoder_fallback &&
            isActive(job.status) &&
            job.profile?.video_encoder !== "cpu" &&
            !fallbackWarned.has(job.id)
          ) {
            fallbackWarned.add(job.id)
            notify.warning(
              t("manage.encode_admin.encoder_fallback_warning", {
                name: job.dst_name || job.source_path,
              }),
            )
          }
        }
        const active = incoming.filter((job) => isActive(job.status))
        setOrder((prev) => orderJobIds(prev, active, activeSort()))
        setSelected((prev) => new Set([...prev].filter((id) => ids.has(id))))
        setExpanded((prev) => new Set([...prev].filter((id) => ids.has(id))))
        activeCount = active.length
      })
      ok = jobsResp.code === 200
    } catch (_) {
      ok = false
      activeCount = 0
    }
    if (!isAdmin()) {
      setOverview(null)
    }
    return { ok, activeCount }
  }

  const schedule = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    if (disposed) return
    if (typeof document !== "undefined" && document.hidden) return
    if (!hasActiveJobs) return
    timer = setTimeout(() => {
      if (typeof document !== "undefined" && document.hidden) return
      void runRefresh()
    }, 3000)
  }

  const runRefresh = async () => {
    if (refreshing) return
    refreshing = true
    try {
      const result = await refresh()
      if (result.ok) {
        hasActiveJobs = result.activeCount > 0
      }
    } finally {
      refreshing = false
      schedule()
    }
  }

  const visibilityHandler = () => {
    if (document.hidden) {
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      return
    }
    void runRefresh()
  }
  document.addEventListener("visibilitychange", visibilityHandler)

  void runRefresh()

  onCleanup(() => {
    disposed = true
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    document.removeEventListener("visibilitychange", visibilityHandler)
  })

  const [cancelLoading, cancelJob] = useFetch((job_id: string): PEmptyResp =>
    r.post(isAdmin() ? "/admin/encode/cancel" : "/fs/encode/cancel", {
      job_id,
    }),
  )
  const [, pauseJob] = useFetch((job_id: string): PEmptyResp =>
    r.post("/admin/encode/pause", { job_id }),
  )
  const [, resumeJob] = useFetch((job_id: string): PEmptyResp =>
    r.post("/admin/encode/resume", { job_id }),
  )
  const [deleteLoading, deleteJobsFetch] = useFetch(
    (
      job_ids: string[],
    ): PResp<{ deleted: number; errors: Record<string, string> }> =>
      r.post("/admin/encode/delete", { job_ids }),
  )
  const [clearLoading, clearFinished] = useFetch(
    (): PResp<{ deleted: number }> => r.post("/admin/encode/clear", {}),
  )

  const notifyIndividualError = (msg: Record<string, string>) => {
    Object.entries(msg).forEach(([key, value]) => {
      notify.error(`${key}: ${value}`)
    })
  }

  const activeIds = createMemo(() =>
    order().filter((id) => {
      const job = jobs[id]
      return job !== undefined && isActive(job.status)
    }),
  )

  const fallbackCounts = createMemo(() => {
    const result: Partial<Record<EncodeStatus, number>> = {}
    for (const job of Object.values(jobs)) {
      result[job.status] = (result[job.status] ?? 0) + 1
    }
    return result
  })
  const counts = () => overview()?.counts ?? fallbackCounts()

  const capacity = () => overview()?.capacity ?? 0
  const pauseSupported = () => overview()?.pause_supported ?? false
  const occupied = () =>
    (counts().downloading ?? 0) +
    (counts().encoding ?? 0) +
    (counts().paused ?? 0) +
    (counts().uploading ?? 0)
  const showSlots = () => overview() !== null && capacity() > 0
  const slotDots = () =>
    Array.from({ length: Math.max(0, capacity()) }, (_, index) => index)
  const slotOccupants = createMemo(() => {
    const statuses: EncodeStatus[] = []
    const add = (status: EncodeStatus) => {
      const count = counts()[status] ?? 0
      for (let index = 0; index < count; index++) {
        statuses.push(status)
      }
    }
    add("encoding")
    add("paused")
    add("downloading")
    add("uploading")
    return statuses
  })

  const summaryText = () => {
    const encoding = counts().encoding ?? 0
    const paused = counts().paused ?? 0
    const pending = counts().pending ?? 0
    const downloading = counts().downloading ?? 0
    const uploading = counts().uploading ?? 0
    const waiting = pending + downloading
    // The active list renders its own empty state; keep the summary blank so
    // the same "no active encode jobs" message is not printed twice.
    if (encoding + paused + waiting + uploading === 0) {
      return ""
    }
    return t("manage.encode_admin.active_summary", {
      running: encoding,
      paused,
      waiting,
    })
  }

  const pendingDetail = () =>
    t("manage.encode_admin.summary_pending_detail", {
      pending: counts().pending ?? 0,
      downloading: counts().downloading ?? 0,
    })

  const pausedCount = () => counts().paused ?? 0
  const pendingCount = () => counts().pending ?? 0
  const showBanner = () => pausedCount() > 0 && pendingCount() > 0

  const queuePositions = createMemo(() => {
    const pending = Object.values(jobs)
      .filter((job) => job.status === "pending")
      .sort((a, b) => {
        const diff = Date.parse(a.created_at) - Date.parse(b.created_at)
        return Number.isNaN(diff) || diff === 0
          ? a.id.localeCompare(b.id)
          : diff
      })
    const positions: Record<string, number> = {}
    pending.forEach((job, index) => {
      positions[job.id] = index + 1
    })
    return positions
  })

  const [filterValue, setFilterValue] = createSignal("")
  const [filter, setFilter] = createSignal(new RegExp(""))
  const [filterFailed, setFilterFailed] = createSignal(false)
  createEffect(() => {
    try {
      setFilter(new RegExp(filterValue()))
      setFilterFailed(false)
    } catch (_) {
      setFilterFailed(true)
    }
  })

  const activeFilteredIds = createMemo(() => {
    const re = filter()
    return activeIds().filter((id) => {
      const job = jobs[id]
      return re.test(
        `${job.id} ${job.status} ${job.source_path} ${outputPath(job)}`,
      )
    })
  })
  const pagedActiveIds = createMemo(() => {
    const start = (activePage() - 1) * activePageSize
    return activeFilteredIds().slice(start, start + activePageSize)
  })

  createEffect(() => {
    const pages = Math.max(
      1,
      Math.ceil(activeFilteredIds().length / activePageSize),
    )
    if (activePage() > pages) {
      resetActivePage()
    }
  })

  const selectedActiveIds = createMemo(() =>
    activeFilteredIds().filter((id) => selected().has(id)),
  )
  const allSelected = createMemo(
    () =>
      activeFilteredIds().length > 0 &&
      activeFilteredIds().every((id) => selected().has(id)),
  )
  const someSelected = createMemo(() =>
    activeFilteredIds().some((id) => selected().has(id)),
  )
  const isIndeterminate = createMemo(() => someSelected() && !allSelected())

  const canPauseSelected = () =>
    pauseSupported() &&
    selectedActiveIds().some((id) => jobs[id].status === "encoding")
  const canResumeSelected = () =>
    pauseSupported() &&
    selectedActiveIds().some((id) => jobs[id].status === "paused")

  const pausedIds = createMemo(() =>
    activeIds().filter((id) => jobs[id].status === "paused"),
  )

  const allActiveExpanded = createMemo(
    () =>
      activeFilteredIds().length > 0 &&
      activeFilteredIds().every((id) => expanded().has(id)),
  )

  const toggleSelected = (id: string, value: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (value) {
        next.add(id)
      } else {
        next.delete(id)
      }
      return next
    })
  }

  const toggleExpanded = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const toggleSelectAll = (value: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      for (const id of activeFilteredIds()) {
        if (value) {
          next.add(id)
        } else {
          next.delete(id)
        }
      }
      return next
    })
  }

  const toggleExpandAll = () => {
    const target = !allActiveExpanded()
    setExpanded((prev) => {
      const next = new Set(prev)
      for (const id of activeFilteredIds()) {
        if (target) {
          next.add(id)
        } else {
          next.delete(id)
        }
      }
      return next
    })
  }

  const changeActiveSort = (value: ActiveSort) => {
    setActiveSort(value)
    const active = Object.values(jobs).filter((job) => isActive(job.status))
    setOrder(orderJobIds([], active, value))
    resetActivePage()
  }

  const jobErrorMessage = (message: string) =>
    message.includes("ENCODE_PAUSE_NOT_READY")
      ? t("manage.encode_admin.pause_not_ready")
      : message

  const runOne = async (
    id: string,
    action: (id: string) => PEmptyResp,
    failureKey?: string,
  ) => {
    const resp = await action(id)
    handleResp(
      resp,
      () => {
        void runRefresh()
      },
      (message) => {
        if (failureKey) {
          if (message.includes("ENCODE_PAUSE_NOT_READY")) {
            notify.error(t("manage.encode_admin.pause_not_ready"))
          } else {
            notify.error(`${t(failureKey)}: ${message}`)
          }
          return
        }
        notify.error(`${id}: ${message}`)
      },
      true,
      false,
    )
  }

  const runBulk = async (
    ids: string[],
    action: (id: string) => PEmptyResp,
    successKey: string,
  ) => {
    if (ids.length === 0) {
      return
    }
    setBulkLoading(true)
    const errors: Record<string, string> = {}
    for (const id of ids) {
      const resp = await action(id)
      if (resp.code !== 200) {
        errors[id] = jobErrorMessage(resp.message)
      }
    }
    setBulkLoading(false)
    notifyIndividualError(errors)
    const succeeded = ids.length - Object.keys(errors).length
    if (succeeded > 0) {
      notify.success(t(successKey, { count: succeeded }))
    }
    await runRefresh()
  }

  const resumeAllPaused = () =>
    void runBulk(pausedIds(), resumeJob, "manage.encode_admin.bulk_resumed")

  const cancelAllPaused = () => {
    if (!window.confirm(t("manage.encode_admin.confirm_cancel_paused"))) {
      return
    }
    void runBulk(pausedIds(), cancelJob, "manage.encode_admin.bulk_cancelled")
  }

  const deleteJobs = async (ids: string[]) => {
    const resp = await deleteJobsFetch(ids)
    handleResp(
      resp,
      (data) => {
        if (data?.errors) {
          notifyIndividualError(data.errors)
        }
        if ((data?.deleted ?? 0) > 0) {
          notify.success(
            t("manage.encode_admin.deleted", { count: data?.deleted ?? 0 }),
          )
        }
        setSelected((prev) => {
          const next = new Set(prev)
          for (const id of ids) {
            next.delete(id)
          }
          return next
        })
        void runRefresh()
      },
      () => notify.error(t("manage.encode_admin.delete_failed")),
    )
  }

  const onClearFinished = async () => {
    const resp = await clearFinished()
    handleResp(
      resp,
      (data) => {
        notify.success(
          t("manage.encode_admin.cleared", { count: data?.deleted ?? 0 }),
        )
        void runRefresh()
      },
      () => notify.error(t("manage.encode_admin.delete_failed")),
    )
  }

  const onSort = (key: SortKey) => {
    if (sortKey() === key) {
      setSortReverse(!sortReverse())
    } else {
      batch(() => {
        setSortKey(key)
        setSortReverse(false)
      })
    }
  }

  const sorter = (a: EncodeJob, b: EncodeJob) => {
    const dir = sortReverse() ? -1 : 1
    switch (sortKey()) {
      case "status":
        return (
          dir *
          (a.status === b.status
            ? a.id > b.id
              ? 1
              : -1
            : a.status > b.status
              ? 1
              : -1)
        )
      case "progress":
        return (
          dir *
          (a.progress === b.progress
            ? a.id > b.id
              ? 1
              : -1
            : a.progress < b.progress
              ? 1
              : -1)
        )
      default:
        return a.created_at < b.created_at ? 1 : -1
    }
  }

  const finishedJobs = createMemo(() =>
    Object.values(jobs)
      .filter((job) => !isActive(job.status))
      .sort(sorter),
  )

  return (
    <VStack w="$full" alignItems="start" spacing="$4">
      <VStack w="$full" alignItems="start" spacing="$1">
        <Heading size="xl">{t("manage.encode_admin.title")}</Heading>
        <Text fontSize="$sm" color="$neutral11">
          {t("manage.encode_admin.desc")}
        </Text>
      </VStack>

      <VStack w="$full" alignItems="stretch" spacing="$3">
        <VStack w="$full" alignItems="start" spacing="$2">
          <Heading size="lg">{t("manage.encode_admin.active_jobs")}</Heading>
          <HStack
            w="$full"
            flexWrap="wrap"
            gap="$3"
            alignItems="center"
            justifyContent="space-between"
          >
            <Text fontSize="$sm" color="$neutral11" title={pendingDetail()}>
              {summaryText()}
            </Text>
            <Show when={showSlots()}>
              <HStack spacing="$2" alignItems="center">
                <Text fontSize="$sm" color="$neutral11">
                  {t("manage.encode_admin.slots", {
                    used: Math.min(occupied(), capacity()),
                    capacity: capacity(),
                  })}
                </Text>
                <HStack spacing="$1" alignItems="center">
                  <For each={slotDots()}>
                    {(index) => {
                      const status = () => slotOccupants()[index]
                      return (
                        <Box
                          w="10px"
                          h="10px"
                          rounded="$full"
                          bg={slotColor(status())}
                          borderWidth={status() ? "0" : "1px"}
                          borderColor="$neutral7"
                          title={slotLabel(status())}
                        />
                      )
                    }}
                  </For>
                </HStack>
              </HStack>
            </Show>
          </HStack>
          <Show when={isAdmin() && showBanner()}>
            <Box
              w="$full"
              p="$3"
              rounded="$lg"
              borderWidth="1px"
              borderColor="$warning7"
              bg="$warning2"
              role="alert"
            >
              <HStack flexWrap="wrap" gap="$2" alignItems="center">
                <Text fontSize="$sm" flex="1">
                  {t("manage.encode_admin.paused_banner", {
                    paused: pausedCount(),
                    pending: pendingCount(),
                  })}
                </Text>
                <Show when={pauseSupported()}>
                  <Button
                    size="sm"
                    colorScheme="accent"
                    loading={bulkLoading()}
                    disabled={bulkLoading()}
                    onClick={resumeAllPaused}
                  >
                    {t("manage.encode_admin.pause_all")}
                  </Button>
                </Show>
                <Button
                  size="sm"
                  colorScheme="danger"
                  loading={bulkLoading()}
                  disabled={bulkLoading()}
                  onClick={cancelAllPaused}
                >
                  {t("manage.encode_admin.cancel_paused_all")}
                </Button>
              </HStack>
            </Box>
          </Show>
        </VStack>

        <HStack gap="$2" flexWrap="wrap" alignItems="center">
          <Show when={isAdmin()}>
            <Checkbox
              aria-label={t("manage.encode_admin.select_all")}
              disabled={activeFilteredIds().length === 0}
              checked={allSelected()}
              indeterminate={isIndeterminate()}
              onChange={(e: any) =>
                toggleSelectAll(e.target.checked as boolean)
              }
            />
          </Show>
          <Show when={isAdmin() && pauseSupported()}>
            <Button
              colorScheme="warning"
              loading={bulkLoading()}
              disabled={bulkLoading() || !canPauseSelected()}
              onClick={() =>
                void runBulk(
                  selectedActiveIds().filter(
                    (id) => jobs[id].status === "encoding",
                  ),
                  pauseJob,
                  "manage.encode_admin.bulk_paused",
                )
              }
            >
              {t("manage.encode_admin.pause_selected")}
            </Button>
            <Button
              colorScheme="accent"
              loading={bulkLoading()}
              disabled={bulkLoading() || !canResumeSelected()}
              onClick={() =>
                void runBulk(
                  selectedActiveIds().filter(
                    (id) => jobs[id].status === "paused",
                  ),
                  resumeJob,
                  "manage.encode_admin.bulk_resumed",
                )
              }
            >
              {t("manage.encode_admin.resume_selected")}
            </Button>
          </Show>
          <Show when={isAdmin()}>
            <Button
              colorScheme="danger"
              loading={bulkLoading()}
              disabled={bulkLoading() || selectedActiveIds().length === 0}
              onClick={() =>
                void runBulk(
                  selectedActiveIds(),
                  cancelJob,
                  "manage.encode_admin.bulk_cancelled",
                )
              }
            >
              {t("manage.encode_admin.cancel_selected")}
            </Button>
          </Show>
          <Button
            colorScheme="neutral"
            disabled={activeFilteredIds().length === 0}
            onClick={toggleExpandAll}
          >
            {allActiveExpanded() ? t("tasks.fold_all") : t("tasks.expand_all")}
          </Button>
          <Button
            colorScheme="accent"
            loading={!!loading()}
            onClick={() => void runRefresh()}
          >
            {t("global.refresh")}
          </Button>
          <Input
            width="auto"
            aria-label={t("manage.encode_admin.filter_active")}
            placeholder={t("tasks.filter")}
            value={filterValue()}
            onInput={(e: any) => {
              setFilterValue(e.target.value as string)
              resetActivePage()
            }}
            invalid={filterFailed()}
          />
          <SelectWrapper
            size="sm"
            ariaLabel={t("manage.encode_admin.sort_active_label")}
            value={activeSort()}
            onChange={changeActiveSort}
            options={[
              {
                value: "active",
                label: t("manage.encode_admin.sort_active"),
              },
              {
                value: "newest",
                label: t("manage.encode_admin.sort_newest"),
              },
            ]}
          />
        </HStack>

        <Show
          when={activeFilteredIds().length > 0}
          fallback={
            <Text color="$neutral11" p="$2">
              {filterValue()
                ? t("manage.encode_admin.active_empty_filter")
                : t("manage.encode_admin.active_empty")}
            </Text>
          }
        >
          <VStack w="$full" alignItems="stretch" spacing="$3">
            <For each={pagedActiveIds()}>
              {(id) => (
                <EncodeJobCard
                  job={jobs[id]}
                  queuePosition={queuePositions()[id]}
                  pauseSupported={isAdmin() && pauseSupported()}
                  showSelection={isAdmin()}
                  selected={selected().has(id)}
                  expanded={expanded().has(id)}
                  onToggleSelected={(value) => toggleSelected(id, value)}
                  onToggleExpanded={() => toggleExpanded(id)}
                  onPause={() =>
                    void runOne(
                      id,
                      pauseJob,
                      "manage.encode_admin.pause_failed",
                    )
                  }
                  onResume={() =>
                    void runOne(
                      id,
                      resumeJob,
                      "manage.encode_admin.resume_failed",
                    )
                  }
                  onCancel={() => void runOne(id, cancelJob)}
                />
              )}
            </For>
            <Paginator
              total={activeFilteredIds().length}
              defaultPageSize={activePageSize}
              setResetCallback={(callback) => {
                resetActivePaginator = callback
              }}
              onChange={(p) => {
                setActivePage(p)
              }}
            />
          </VStack>
        </Show>
      </VStack>

      <FinishedJobsSection
        jobs={finishedJobs}
        selected={selected}
        expanded={expanded}
        sortKey={sortKey}
        sortReverse={sortReverse}
        onSort={onSort}
        onToggleSelected={toggleSelected}
        onToggleExpanded={toggleExpanded}
        onRefresh={() => void runRefresh()}
        refreshLoading={() => !!loading()}
        onDeleteSelected={(ids) => void deleteJobs(ids)}
        deleteSelectedLoading={() => !!deleteLoading()}
        onDeleteOne={(id) => void deleteJobs([id])}
        deleteLoading={() => !!deleteLoading()}
        onClearFinished={() => void onClearFinished()}
        clearLoading={() => !!clearLoading()}
        adminControls={isAdmin()}
      />
    </VStack>
  )
}

export default Encode

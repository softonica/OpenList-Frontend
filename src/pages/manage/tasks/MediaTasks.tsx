import {
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  Heading,
  HStack,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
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
  on,
  onCleanup,
  Show,
  untrack,
} from "solid-js"
import { createStore, reconcile } from "solid-js/store"
import { Paginator, SelectWrapper } from "~/components"
import { useManageTitle, useT } from "~/hooks"
import type {
  MediaJobSummary,
  MediaKind,
  MediaJobsListParams,
  MediaOverview,
  MediaStatus,
} from "~/types/media"
import { notify } from "~/utils"
import {
  formatBytes,
  formatPercent,
  mediaOutputName,
  outputPath as jobOutputPath,
  phaseLabelKey,
  retryEligible,
  statusColor,
  statusLabelKey,
} from "~/utils/mediaFormat"
import {
  cancelMediaJob,
  clearMediaJobs,
  deleteMediaJobs,
  listMediaJobs,
  retryMediaJob,
} from "~/utils/request_media"
import MediaJobCard from "./MediaJobCard"

export interface MediaTasksProps {
  kind: MediaKind
}

type HistorySort = NonNullable<MediaJobsListParams["sort"]>
type HistoryOrder = NonNullable<MediaJobsListParams["order"]>

const HISTORY_PAGE_SIZE = 20

const ALL_STATUSES: MediaStatus[] = [
  "pending",
  "downloading",
  "processing",
  "uploading",
  "done",
  "failed",
  "cancelled",
]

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

const baseName = (path: string) => {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path || "—"
}

const jobName = (job: MediaJobSummary) => {
  // The server sorts `name` by dst_name, so the Name column displays the
  // destination name first to stay consistent with the sorted order; fall
  // back to the output path basename, then the source basename.
  if (job.dst_name) {
    return job.dst_name
  }
  const fromOutput = mediaOutputName(job)
  if (fromOutput !== "—") {
    return fromOutput
  }
  return baseName(job.source_path || jobOutputPath(job))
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

const errorText = (job: MediaJobSummary) => {
  const code = job.error_code
  const message = job.error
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

const toggleValue = (prev: Set<string>, id: string) => {
  const next = new Set(prev)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  return next
}

const pruneSet = (prev: Set<string>, keep: Set<string>) =>
  new Set([...prev].filter((id) => keep.has(id)))

interface RowDetailProps {
  label: string
  value: string
  mono?: boolean
  danger?: boolean
}

const RowDetail = (props: RowDetailProps) => (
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

interface OverviewCardProps {
  label: string
  value: number
}

const OverviewCard = (props: OverviewCardProps) => (
  <Box
    w="8.5rem"
    minW="8.5rem"
    p="$3"
    rounded="$lg"
    borderWidth="1px"
    borderColor="$neutral5"
    shadow="$sm"
  >
    <VStack alignItems="flex-start" spacing="$1">
      <Text fontSize="$xs" color="$neutral10" letterSpacing="0.04em">
        {props.label}
      </Text>
      <Text fontSize="$lg" fontWeight="$semibold">
        {props.value}
      </Text>
    </VStack>
  </Box>
)

export default function MediaTasks(props: MediaTasksProps) {
  const t = useT()
  useManageTitle(
    props.kind === "mux"
      ? "manage.sidemenu.muxer_tasks"
      : "manage.sidemenu.demuxer_tasks",
  )

  // Jobs live in id-keyed stores reconciled in place on every poll, with
  // separate order lists. `<For>` over the stable id strings therefore
  // keeps each row/card (and its local state, e.g. an open Cancel confirm
  // modal or a focused control) mounted across polls while store updates
  // still refresh the displayed fields — the same pattern as Encode.tsx.
  const [activeJobsById, setActiveJobsById] = createStore<
    Record<string, MediaJobSummary>
  >({})
  const [activeOrder, setActiveOrder] = createSignal<string[]>([])
  const [historyJobsById, setHistoryJobsById] = createStore<
    Record<string, MediaJobSummary>
  >({})
  const [historyOrder, setHistoryOrder] = createSignal<string[]>([])
  const activeJobs = () =>
    activeOrder()
      .map((id) => activeJobsById[id])
      .filter((job): job is MediaJobSummary => job !== undefined)
  const historyJobs = () =>
    historyOrder()
      .map((id) => historyJobsById[id])
      .filter((job): job is MediaJobSummary => job !== undefined)
  const [historyTotal, setHistoryTotal] = createSignal(0)
  const [overview, setOverview] = createSignal<MediaOverview | null>(null)
  const [initialLoading, setInitialLoading] = createSignal(true)
  // Only manual Refresh clicks spin the button; polls must not.
  const [manualRefreshLoading, setManualRefreshLoading] = createSignal(false)
  const [loadError, setLoadError] = createSignal("")

  const [selected, setSelected] = createSignal<Set<string>>(new Set())
  const [activeExpanded, setActiveExpanded] = createSignal<Set<string>>(
    new Set(),
  )
  const [historyExpanded, setHistoryExpanded] = createSignal<Set<string>>(
    new Set(),
  )

  const [queryInput, setQueryInput] = createSignal("")
  const [debouncedQuery, setDebouncedQuery] = createSignal("")
  const [statusFilter, setStatusFilter] = createSignal<string>("")
  const [sortKey, setSortKey] = createSignal<HistorySort>("created_at")
  const [sortOrder, setSortOrder] = createSignal<HistoryOrder>("desc")
  const [page, setPage] = createSignal(1)

  const [retryLoadingId, setRetryLoadingId] = createSignal<string | undefined>(
    undefined,
  )
  const [bulkRetryLoading, setBulkRetryLoading] = createSignal(false)
  const [deleteLoading, setDeleteLoading] = createSignal(false)
  const [clearLoading, setClearLoading] = createSignal(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = createSignal(false)
  const [clearConfirmOpen, setClearConfirmOpen] = createSignal(false)

  let resetPaginator: ((page?: number) => void) | undefined

  let refreshing = false
  let pendingRefresh = false
  let pendingManualRefresh = false
  let disposed = false
  let debounceTimer: ReturnType<typeof setTimeout> | undefined

  const fetchJobs = async (): Promise<void> => {
    try {
      const snapshot = untrack(() => ({
        status: statusFilter(),
        q: debouncedQuery(),
        sort: sortKey(),
        order: sortOrder(),
        page: page(),
      }))
      const [activeResp, historyResp] = await Promise.all([
        listMediaJobs({
          kind: props.kind,
          status_group: "active",
          sort: "created_at",
          order: "asc",
          page: 1,
          page_size: 100,
        }),
        listMediaJobs({
          kind: props.kind,
          status_group: "finished",
          status: (snapshot.status || undefined) as MediaStatus | undefined,
          q: snapshot.q || undefined,
          sort: snapshot.sort,
          order: snapshot.order,
          page: snapshot.page,
          page_size: 20,
        }),
      ])

      let ok = false
      let errorMessage = ""
      let activeItems: MediaJobSummary[] | undefined
      let historyItems: MediaJobSummary[] | undefined
      let fetchedHistoryTotal = 0

      if (activeResp.code === 200) {
        const items = activeResp.data?.items ?? []
        activeItems = items
        const nextActive: Record<string, MediaJobSummary> = {}
        for (const job of items) {
          nextActive[job.id] = job
        }
        batch(() => {
          setActiveJobsById(reconcile(nextActive))
          setActiveOrder(items.map((job) => job.id))
          if (activeResp.data?.overview) {
            setOverview(activeResp.data.overview)
          }
        })
        ok = true
      } else {
        errorMessage = activeResp.message
      }

      if (historyResp.code === 200) {
        const items = historyResp.data?.items ?? []
        historyItems = items
        fetchedHistoryTotal = historyResp.data?.total ?? items.length
        const nextHistory: Record<string, MediaJobSummary> = {}
        for (const job of items) {
          nextHistory[job.id] = job
        }
        batch(() => {
          setHistoryJobsById(reconcile(nextHistory))
          setHistoryOrder(items.map((job) => job.id))
          setHistoryTotal(fetchedHistoryTotal)
          if (!activeItems && historyResp.data?.overview) {
            setOverview(historyResp.data.overview)
          }
        })
        ok = true
      } else if (!errorMessage) {
        errorMessage = historyResp.message
      }

      if (activeItems) {
        const keep = new Set(activeItems.map((job) => job.id))
        setActiveExpanded((prev) => pruneSet(prev, keep))
      }
      if (historyItems) {
        const keep = new Set(historyItems.map((job) => job.id))
        setSelected((prev) => pruneSet(prev, keep))
        setHistoryExpanded((prev) => pruneSet(prev, keep))
      }

      if (ok) {
        setLoadError("")
      } else {
        setLoadError(
          errorMessage
            ? `${t("manage.media_tasks.load_failed")}: ${errorMessage}`
            : t("manage.media_tasks.load_failed"),
        )
      }

      const pages = Math.max(
        1,
        Math.ceil(fetchedHistoryTotal / HISTORY_PAGE_SIZE),
      )
      if (historyItems && snapshot.page > pages) {
        setPage(pages)
        resetPaginator?.(pages)
      }
    } catch (err) {
      setLoadError(
        err instanceof Error && err.message
          ? `${t("manage.media_tasks.load_failed")}: ${err.message}`
          : t("manage.media_tasks.load_failed"),
      )
    } finally {
      setInitialLoading(false)
    }
  }

  // Queue at most one trailing refresh while a fetch is in flight instead
  // of dropping the request, so the latest poll/filter/page state is never
  // lost. Manual clicks also drive the button spinner (and only those).
  const refresh = async (manual = false): Promise<void> => {
    if (disposed) {
      return
    }
    if (manual) {
      setManualRefreshLoading(true)
    }
    if (refreshing) {
      pendingRefresh = true
      if (manual) {
        pendingManualRefresh = true
      }
      return
    }
    refreshing = true
    try {
      for (;;) {
        const wasManual = pendingManualRefresh
        pendingRefresh = false
        pendingManualRefresh = false
        await fetchJobs()
        if (disposed || !pendingRefresh) {
          break
        }
        if (!wasManual && !pendingManualRefresh) {
          setManualRefreshLoading(false)
        }
      }
    } finally {
      refreshing = false
      if (!pendingRefresh) {
        setManualRefreshLoading(false)
      }
    }
  }

  // Server-side history refetch whenever paging/filter/sort changes. The
  // handlers below reset the page first, so this effect fires exactly once
  // per user change (plus once when a stale page is clamped in refresh).
  createEffect(
    on(
      () => [page(), sortKey(), sortOrder(), statusFilter(), debouncedQuery()],
      () => {
        void refresh()
      },
      { defer: true },
    ),
  )

  // Debounce the free-text search before it reaches the server query.
  createEffect(
    on(
      () => queryInput(),
      (value) => {
        if (debounceTimer !== undefined) {
          clearTimeout(debounceTimer)
        }
        debounceTimer = setTimeout(() => {
          batch(() => {
            setDebouncedQuery(value.trim())
            setPage(1)
            setSelected(new Set<string>())
          })
          resetPaginator?.()
        }, 400)
      },
      { defer: true },
    ),
  )

  const shouldPoll = createMemo(
    () => (overview()?.active_total ?? 0) > 0 || activeJobs().length > 0,
  )

  // Poll every 3s only while there are active jobs; the interval is torn
  // down (and recreated) whenever the active state flips, and ticks are
  // skipped while the tab is hidden.
  createEffect(() => {
    if (!shouldPoll()) {
      return
    }
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) {
        return
      }
      void refresh()
    }, 3000)
    onCleanup(() => clearInterval(timer))
  })

  const visibilityHandler = () => {
    if (typeof document !== "undefined" && !document.hidden) {
      void refresh()
    }
  }
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", visibilityHandler)
  }

  onCleanup(() => {
    disposed = true
    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer)
      debounceTimer = undefined
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", visibilityHandler)
    }
  })

  void refresh()

  const counts = createMemo(() => overview()?.counts ?? {})
  const capacity = () => overview()?.capacity ?? 0
  const activeTotal = () => overview()?.active_total ?? activeJobs().length
  const finishedCount = createMemo(
    () =>
      (counts().done ?? 0) + (counts().failed ?? 0) + (counts().cancelled ?? 0),
  )

  const selectedJobs = createMemo(() =>
    historyJobs().filter((job) => selected().has(job.id)),
  )
  const selectedEligibleJobs = createMemo(() =>
    selectedJobs().filter((job) => retryEligible(job.status)),
  )
  const allSelected = createMemo(
    () =>
      historyJobs().length > 0 &&
      historyJobs().every((job) => selected().has(job.id)),
  )
  const isIndeterminate = createMemo(
    () => historyJobs().some((job) => selected().has(job.id)) && !allSelected(),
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

  const toggleSelectAll = (value: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      for (const job of historyJobs()) {
        if (value) {
          next.add(job.id)
        } else {
          next.delete(job.id)
        }
      }
      return next
    })
  }

  const toggleActiveExpanded = (id: string) =>
    setActiveExpanded((prev) => toggleValue(prev, id))
  const toggleHistoryExpanded = (id: string) =>
    setHistoryExpanded((prev) => toggleValue(prev, id))

  const applyFilterChange = (update: () => void) => {
    batch(() => {
      update()
      setPage(1)
      setSelected(new Set<string>())
    })
    resetPaginator?.()
  }

  const handleSortHeader = (key: HistorySort) => {
    if (sortKey() === key) {
      applyFilterChange(() =>
        setSortOrder(sortOrder() === "asc" ? "desc" : "asc"),
      )
    } else {
      applyFilterChange(() => {
        setSortKey(key)
        setSortOrder(key === "name" ? "asc" : "desc")
      })
    }
  }

  const sortIndicator = (key: HistorySort) =>
    sortKey() === key ? (sortOrder() === "asc" ? " ↑" : " ↓") : ""

  const sortHeaderProps = (key: HistorySort) => ({
    cursor: "pointer",
    onClick: () => handleSortHeader(key),
  })

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage)
    setSelected(new Set<string>())
  }

  const notifyIdErrors = (errors?: Record<string, string>) => {
    if (!errors) {
      return
    }
    Object.entries(errors).forEach(([id, message]) => {
      notify.error(`${id}: ${message}`)
    })
  }

  const handleCancel = async (job: MediaJobSummary) => {
    try {
      const resp = await cancelMediaJob(job.id)
      if (resp.code === 200) {
        notify.success(
          t("manage.media_tasks.cancel_success", { name: jobName(job) }),
        )
        await refresh()
      } else {
        notify.error(
          resp.message
            ? `${t("manage.media_tasks.cancel_failed")}: ${resp.message}`
            : t("manage.media_tasks.cancel_failed"),
        )
      }
    } catch (_) {
      notify.error(t("manage.media_tasks.cancel_failed"))
    }
  }

  const handleRetry = async (job: MediaJobSummary) => {
    if (retryLoadingId() !== undefined) {
      return
    }
    setRetryLoadingId(job.id)
    try {
      const resp = await retryMediaJob(job.id)
      if (resp.code === 200 || resp.code === 202) {
        notify.success(
          t("manage.media_tasks.retry_success", { name: jobName(job) }),
        )
        await refresh()
      } else {
        notify.error(
          resp.message
            ? `${t("manage.media_tasks.retry_failed")}: ${resp.message}`
            : t("manage.media_tasks.retry_failed"),
        )
      }
    } catch (_) {
      notify.error(t("manage.media_tasks.retry_failed"))
    } finally {
      setRetryLoadingId(undefined)
    }
  }

  const handleBulkRetry = async () => {
    const jobs = selectedEligibleJobs()
    if (jobs.length === 0 || bulkRetryLoading()) {
      return
    }
    setBulkRetryLoading(true)
    const errors: Record<string, string> = {}
    let succeeded = 0
    try {
      for (const job of jobs) {
        try {
          const resp = await retryMediaJob(job.id)
          if (resp.code === 200 || resp.code === 202) {
            succeeded++
          } else {
            errors[job.id] =
              resp.message || t("manage.media_tasks.retry_failed")
          }
        } catch (_) {
          errors[job.id] = t("manage.media_tasks.retry_failed")
        }
      }
    } finally {
      setBulkRetryLoading(false)
    }
    notifyIdErrors(errors)
    if (succeeded > 0) {
      notify.success(
        t("manage.media_tasks.bulk_retry_success", { count: succeeded }),
      )
    }
    const attempted = new Set(jobs.map((job) => job.id))
    setSelected((prev) => new Set([...prev].filter((id) => !attempted.has(id))))
    await refresh()
  }

  const handleDeleteSelected = async () => {
    const ids = selectedJobs().map((job) => job.id)
    if (ids.length === 0 || deleteLoading()) {
      return
    }
    setDeleteConfirmOpen(false)
    setDeleteLoading(true)
    try {
      const resp = await deleteMediaJobs(ids)
      if (resp.code === 200) {
        notifyIdErrors(resp.data?.errors)
        const deleted = resp.data?.deleted ?? 0
        if (deleted > 0) {
          notify.success(
            t("manage.media_tasks.delete_success", { count: deleted }),
          )
        }
        const attempted = new Set(ids)
        setSelected(
          (prev) => new Set([...prev].filter((id) => !attempted.has(id))),
        )
        await refresh()
      } else {
        notify.error(
          resp.message
            ? `${t("manage.media_tasks.delete_failed")}: ${resp.message}`
            : t("manage.media_tasks.delete_failed"),
        )
      }
    } catch (_) {
      notify.error(t("manage.media_tasks.delete_failed"))
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleClearFinished = async () => {
    if (clearLoading()) {
      return
    }
    setClearConfirmOpen(false)
    setClearLoading(true)
    try {
      const resp = await clearMediaJobs(props.kind, [])
      if (resp.code === 200) {
        notifyIdErrors(resp.data?.errors)
        const deleted = resp.data?.deleted ?? 0
        if (deleted > 0) {
          notify.success(
            t("manage.media_tasks.clear_success", { count: deleted }),
          )
        }
        setSelected(new Set<string>())
        await refresh()
      } else {
        notify.error(
          resp.message
            ? `${t("manage.media_tasks.clear_failed")}: ${resp.message}`
            : t("manage.media_tasks.clear_failed"),
        )
      }
    } catch (_) {
      notify.error(t("manage.media_tasks.clear_failed"))
    } finally {
      setClearLoading(false)
    }
  }

  const kindLabel = () => t(`manage.media_tasks.kind_${props.kind}`)

  return (
    <VStack w="$full" alignItems="start" spacing="$4">
      <VStack w="$full" alignItems="start" spacing="$1">
        <Heading size="xl">
          {t(
            props.kind === "mux"
              ? "manage.sidemenu.muxer_tasks"
              : "manage.sidemenu.demuxer_tasks",
          )}
        </Heading>
        <Text fontSize="$sm" color="$neutral11">
          {t("manage.media_tasks.page_desc")}
        </Text>
      </VStack>

      <Show when={loadError()}>
        <Box
          w="$full"
          p="$3"
          rounded="$lg"
          borderWidth="1px"
          borderColor="$danger7"
          bg="$danger2"
          role="alert"
        >
          <Text fontSize="$sm" color="$danger11">
            {loadError()}
          </Text>
        </Box>
      </Show>

      <VStack w="$full" alignItems="start" spacing="$2">
        <Heading size="lg">{t("manage.media_tasks.overview_title")}</Heading>
        <HStack gap="$2" flexWrap="wrap">
          <OverviewCard
            label={t("manage.media_tasks.overview_capacity")}
            value={capacity()}
          />
          <OverviewCard
            label={t("manage.media_tasks.overview_active")}
            value={activeTotal()}
          />
          <For each={ALL_STATUSES}>
            {(status) => (
              <OverviewCard
                label={t(statusLabelKey(status))}
                value={counts()[status] ?? 0}
              />
            )}
          </For>
        </HStack>
      </VStack>

      <VStack w="$full" alignItems="start" spacing="$2">
        <Heading size="lg">{t("manage.media_tasks.active_jobs")}</Heading>
        <Show
          when={!initialLoading()}
          fallback={
            <Text color="$neutral11" p="$2">
              {t("manage.media_tasks.loading")}
            </Text>
          }
        >
          <Show
            when={activeJobs().length > 0}
            fallback={
              <Text color="$neutral11" p="$2">
                {t("manage.media_tasks.active_empty")}
              </Text>
            }
          >
            <VStack w="$full" alignItems="stretch" spacing="$3">
              <For each={activeOrder()}>
                {(id) => (
                  <MediaJobCard
                    job={activeJobsById[id]}
                    expanded={activeExpanded().has(id)}
                    onToggleExpanded={() => toggleActiveExpanded(id)}
                    onCancel={() => {
                      const job = activeJobsById[id]
                      if (job) {
                        void handleCancel(job)
                      }
                    }}
                  />
                )}
              </For>
            </VStack>
          </Show>
        </Show>
      </VStack>

      <VStack w="$full" alignItems="start" spacing="$2">
        <Heading size="lg">{t("manage.media_tasks.history_jobs")}</Heading>

        <HStack gap="$2" flexWrap="wrap" alignItems="center">
          <Button
            colorScheme="accent"
            loading={manualRefreshLoading()}
            onClick={() => void refresh(true)}
          >
            {t("global.refresh")}
          </Button>
          <Input
            width="auto"
            aria-label={t("manage.media_tasks.search_placeholder")}
            placeholder={t("manage.media_tasks.search_placeholder")}
            value={queryInput()}
            onInput={(e: any) => setQueryInput(e.target.value as string)}
          />
          <SelectWrapper
            size="sm"
            ariaLabel={t("manage.media_tasks.status_filter_label")}
            value={statusFilter()}
            onChange={(value: string) =>
              applyFilterChange(() => setStatusFilter(value))
            }
            options={[
              {
                value: "",
                label: t("manage.media_tasks.status_all"),
              },
              {
                value: "done",
                label: t(statusLabelKey("done")),
              },
              {
                value: "failed",
                label: t(statusLabelKey("failed")),
              },
              {
                value: "cancelled",
                label: t(statusLabelKey("cancelled")),
              },
            ]}
          />
          <SelectWrapper
            size="sm"
            ariaLabel={t("manage.media_tasks.sort_label")}
            value={sortKey()}
            onChange={(value: HistorySort) =>
              applyFilterChange(() => setSortKey(value))
            }
            options={[
              {
                value: "created_at",
                label: t("manage.media_tasks.sort_created_at"),
              },
              {
                value: "started_at",
                label: t("manage.media_tasks.sort_started_at"),
              },
              {
                value: "finished_at",
                label: t("manage.media_tasks.sort_finished_at"),
              },
              {
                value: "status",
                label: t("manage.media_tasks.sort_status"),
              },
              {
                value: "name",
                label: t("manage.media_tasks.sort_name"),
              },
            ]}
          />
          <SelectWrapper
            size="sm"
            ariaLabel={t("manage.media_tasks.sort_order_label")}
            value={sortOrder()}
            onChange={(value: HistoryOrder) =>
              applyFilterChange(() => setSortOrder(value))
            }
            options={[
              { value: "asc", label: t("manage.media_tasks.sort_asc") },
              { value: "desc", label: t("manage.media_tasks.sort_desc") },
            ]}
          />
          <Button
            colorScheme="accent"
            loading={bulkRetryLoading()}
            disabled={bulkRetryLoading() || selectedEligibleJobs().length === 0}
            onClick={() => void handleBulkRetry()}
          >
            {t("manage.media_tasks.retry_selected")}
          </Button>
          <Button
            colorScheme="warning"
            loading={deleteLoading()}
            disabled={deleteLoading() || selectedJobs().length === 0}
            onClick={() => setDeleteConfirmOpen(true)}
          >
            {t("manage.media_tasks.delete_selected")}
          </Button>
          <Button
            colorScheme="danger"
            loading={clearLoading()}
            disabled={clearLoading() || finishedCount() === 0}
            onClick={() => setClearConfirmOpen(true)}
          >
            {t("manage.media_tasks.clear_finished")}
          </Button>
        </HStack>

        <VStack
          w={{ "@initial": "1200px", "@lg": "$full" }}
          overflowX="auto"
          shadow="$md"
          rounded="$lg"
          spacing="$1"
          p="$1"
        >
          <HStack class="title" w="$full" minW="1200px" spacing="$2" p="$2">
            <HStack w="2rem">
              <Checkbox
                aria-label={t("manage.media_tasks.select_all")}
                disabled={historyJobs().length === 0}
                checked={allSelected()}
                indeterminate={isIndeterminate()}
                onChange={(e: any) =>
                  toggleSelectAll(e.target.checked as boolean)
                }
              />
            </HStack>
            <Text w="13rem" {...headerProps} {...sortHeaderProps("name")}>
              {t("manage.media_tasks.column_name")}
              {sortIndicator("name")}
            </Text>
            <Text flex="1" minW="0" {...headerProps}>
              {t("manage.media_tasks.detail_source")}
            </Text>
            <Text flex="1" minW="0" {...headerProps}>
              {t("manage.media_tasks.detail_destination")}
            </Text>
            <Text w="8rem" {...headerProps} {...sortHeaderProps("status")}>
              {t("manage.media_tasks.column_status")}
              {sortIndicator("status")}
            </Text>
            <Text w="6rem" {...headerProps}>
              {t("manage.media_tasks.progress")}
            </Text>
            <Text w="11rem" {...headerProps} {...sortHeaderProps("created_at")}>
              {t("manage.media_tasks.column_time")}
              {sortIndicator("created_at")}
            </Text>
            <Text w="12rem" {...headerProps}>
              {t("manage.media_tasks.detail_error")}
            </Text>
            <Flex w="11rem" gap="$2">
              <Spacer />
              <Text {...headerProps}>{t("manage.media_tasks.details")}</Text>
            </Flex>
          </HStack>

          <Show
            when={!initialLoading() || historyJobs().length > 0}
            fallback={
              <Text color="$neutral11" p="$2">
                {t("manage.media_tasks.loading")}
              </Text>
            }
          >
            <For each={historyOrder()}>
              {(id) => {
                // `reconcile` keeps this store object's identity stable
                // across polls, so the row (and its expanded/selection
                // state) survives while the fields below update in place.
                const job = historyJobsById[id]
                const destination = () =>
                  jobOutputPath(job) || job.dst_dir || "—"
                const timeValue = () =>
                  job.finished_at || job.started_at || job.created_at
                const fullError = () => errorText(job)
                const outputs = () => job.outputs ?? []
                const warnings = () => job.warnings ?? []
                const sourceOutcomes = () => job.source_outcomes ?? []
                return (
                  <VStack w="$full" minW="1200px" spacing="$1">
                    <HStack
                      w="$full"
                      spacing="$2"
                      alignItems="center"
                      borderTopWidth="1px"
                      borderColor="$neutral4"
                      p="$2"
                    >
                      <HStack w="2rem">
                        <Checkbox
                          aria-label={t("manage.media_tasks.select_job", {
                            name: jobName(job),
                          })}
                          checked={selected().has(job.id)}
                          onChange={(e: any) =>
                            toggleSelected(job.id, e.target.checked as boolean)
                          }
                        />
                      </HStack>
                      <VStack w="13rem" alignItems="start" spacing="0" minW="0">
                        <Text
                          w="$full"
                          fontWeight="$medium"
                          title={destination() || job.source_path}
                          {...cellProps}
                        >
                          {jobName(job)}
                        </Text>
                        <HStack spacing="$1" alignItems="center" minW="0">
                          <Badge colorScheme="neutral" variant="subtle">
                            {t(`manage.media_tasks.kind_${job.kind}`)}
                          </Badge>
                          <Text
                            fontSize="$xs"
                            color="$neutral11"
                            fontFamily="$mono"
                            title={job.id}
                            css={cellProps.css}
                          >
                            {job.id}
                          </Text>
                        </HStack>
                      </VStack>
                      <Text
                        flex="1"
                        minW="0"
                        title={job.source_path || "—"}
                        {...cellProps}
                      >
                        {job.source_path || "—"}
                      </Text>
                      <Text
                        flex="1"
                        minW="0"
                        title={destination()}
                        {...cellProps}
                      >
                        {destination()}
                      </Text>
                      <HStack w="8rem">
                        <Badge colorScheme={statusColor(job.status)}>
                          {t(statusLabelKey(job.status))}
                        </Badge>
                      </HStack>
                      <Text w="6rem" {...cellProps}>
                        {formatPercent(job.progress)}
                      </Text>
                      <Text w="11rem" title={timeValue()} {...cellProps}>
                        {formatLocal(timeValue()) ?? "—"}
                      </Text>
                      <Text
                        w="12rem"
                        color={fullError() ? "$danger11" : undefined}
                        title={fullError()}
                        {...cellProps}
                      >
                        {fullError() || "—"}
                      </Text>
                      <Flex w="11rem" gap="$2" justifyContent="flex-end">
                        <Button
                          size="xs"
                          colorScheme="neutral"
                          aria-expanded={historyExpanded().has(job.id)}
                          onClick={() => toggleHistoryExpanded(job.id)}
                        >
                          {t("manage.media_tasks.details")}
                        </Button>
                        <Show when={retryEligible(job.status)}>
                          <Button
                            size="xs"
                            colorScheme="accent"
                            loading={retryLoadingId() === job.id}
                            disabled={
                              retryLoadingId() !== undefined &&
                              retryLoadingId() !== job.id
                            }
                            onClick={() => void handleRetry(job)}
                          >
                            {t("manage.media_tasks.retry")}
                          </Button>
                        </Show>
                      </Flex>
                    </HStack>

                    <Show when={historyExpanded().has(job.id)}>
                      <VStack
                        w="$full"
                        alignItems="stretch"
                        spacing="$3"
                        px="$2"
                        pb="$3"
                      >
                        <Box
                          w="$full"
                          p="$3"
                          rounded="$md"
                          borderWidth="1px"
                          borderColor="$neutral5"
                          bg="$neutral2"
                          css={{
                            display: "grid",
                            gridTemplateColumns:
                              "repeat(auto-fit, minmax(180px, 1fr))",
                            gap: "$3",
                          }}
                        >
                          <RowDetail
                            label={t("manage.media_tasks.detail_id")}
                            value={job.id}
                            mono
                          />
                          <RowDetail
                            label={t("manage.media_tasks.detail_owner")}
                            value={job.owner_id || "—"}
                            mono
                          />
                          <RowDetail
                            label={t("manage.media_tasks.detail_mode")}
                            value={t(`manage.media_tasks.mode_${job.mode}`)}
                          />
                          <RowDetail
                            label={t("manage.media_tasks.phase")}
                            value={t(phaseLabelKey(job.phase))}
                          />
                          <RowDetail
                            label={t("manage.media_tasks.detail_created")}
                            value={formatLocal(job.created_at) ?? "—"}
                          />
                          <RowDetail
                            label={t("manage.media_tasks.detail_started")}
                            value={formatLocal(job.started_at) ?? "—"}
                          />
                          <RowDetail
                            label={t("manage.media_tasks.detail_finished")}
                            value={formatLocal(job.finished_at) ?? "—"}
                          />
                          <RowDetail
                            label={t("manage.media_tasks.detail_updated")}
                            value={formatLocal(job.updated_at) ?? "—"}
                          />
                          <RowDetail
                            label={t("manage.media_tasks.detail_source")}
                            value={job.source_path || "—"}
                            mono
                          />
                          <RowDetail
                            label={t("manage.media_tasks.detail_destination")}
                            value={job.dst_dir || "—"}
                            mono
                          />
                          <RowDetail
                            label={t("manage.media_tasks.detail_output")}
                            value={destination()}
                            mono
                          />
                          <Show when={job.retry_of}>
                            <RowDetail
                              label={t("manage.media_tasks.detail_retry_of")}
                              value={job.retry_of}
                              mono
                            />
                          </Show>
                          <Show when={fullError()}>
                            <RowDetail
                              label={t("manage.media_tasks.detail_error")}
                              value={fullError()}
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
                                      <Badge
                                        colorScheme="neutral"
                                        variant="subtle"
                                      >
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
                                <HStack
                                  w="$full"
                                  spacing="$2"
                                  alignItems="center"
                                  minW="0"
                                >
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
                  </VStack>
                )
              }}
            </For>
            <Show when={historyJobs().length === 0}>
              <Text color="$neutral11" p="$2">
                {t("manage.media_tasks.history_empty")}
              </Text>
            </Show>
          </Show>
        </VStack>

        <Paginator
          total={historyTotal()}
          defaultPageSize={HISTORY_PAGE_SIZE}
          setResetCallback={(callback) => {
            resetPaginator = callback
          }}
          onChange={(nextPage) => handlePageChange(nextPage)}
        />
      </VStack>

      <Modal
        opened={deleteConfirmOpen()}
        onClose={() => setDeleteConfirmOpen(false)}
      >
        <ModalOverlay />
        <ModalContent>
          <ModalCloseButton aria-label={t("manage.media_tasks.cancel")} />
          <ModalHeader>
            {t("manage.media_tasks.delete_confirm_title")}
          </ModalHeader>
          <ModalBody>
            <Text fontSize="$sm" css={{ wordBreak: "break-word" }}>
              {t("manage.media_tasks.delete_confirm_message", {
                count: selectedJobs().length,
              })}
            </Text>
          </ModalBody>
          <ModalFooter display="flex" gap="$2">
            <Button
              colorScheme="neutral"
              onClick={() => setDeleteConfirmOpen(false)}
            >
              {t("manage.media_tasks.cancel")}
            </Button>
            <Button
              colorScheme="danger"
              loading={deleteLoading()}
              onClick={() => void handleDeleteSelected()}
            >
              {t("manage.media_tasks.confirm_delete")}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal
        opened={clearConfirmOpen()}
        onClose={() => setClearConfirmOpen(false)}
      >
        <ModalOverlay />
        <ModalContent>
          <ModalCloseButton aria-label={t("manage.media_tasks.cancel")} />
          <ModalHeader>
            {t("manage.media_tasks.clear_confirm_title")}
          </ModalHeader>
          <ModalBody>
            <Text fontSize="$sm" css={{ wordBreak: "break-word" }}>
              {t("manage.media_tasks.clear_confirm_message", {
                kind: kindLabel(),
              })}
            </Text>
          </ModalBody>
          <ModalFooter display="flex" gap="$2">
            <Button
              colorScheme="neutral"
              onClick={() => setClearConfirmOpen(false)}
            >
              {t("manage.media_tasks.cancel")}
            </Button>
            <Button
              colorScheme="danger"
              loading={clearLoading()}
              onClick={() => void handleClearFinished()}
            >
              {t("manage.media_tasks.confirm_clear")}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </VStack>
  )
}

import {
  Box,
  Button,
  Checkbox,
  Flex,
  HStack,
  Input,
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
  onCleanup,
  Show,
} from "solid-js"
import { createStore, reconcile } from "solid-js/store"
import { Paginator } from "~/components"
import { useFetch, useManageTitle, useT } from "~/hooks"
import type { EncodeJob, EncodeOverview, EncodeStatus } from "~/types/encode"
import { UserMethods, formatDuration, PEmptyResp, PResp } from "~/types"
import type { Resp } from "~/types"
import { handleResp, notify, r } from "~/utils"
import { createCoalescedRunner, encodeJobsPath } from "~/utils/encodeJobs"
import { me } from "~/store"
import {
  encodePollDelay,
  encodeRetryEligible,
  orderActiveEncodeJobIds,
} from "~/utils/encodeFormat"
import EncodeJobCard from "./EncodeJobCard"
import {
  darkPalette,
  taskCssVars,
  encodeStatusTone,
  statusBorderColor,
  TaskButtonRow,
  lightPalette,
} from "./taskUi"
import type { Palette } from "./taskUi"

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

interface FinishedJobsResponse {
  items: EncodeJob[]
  total: number
  page: number
  page_size: number
}

const STATUS_LABEL_KEY: Record<EncodeStatus, string> = {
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

const baseName = (path?: string) => {
  if (!path) {
    return "—"
  }
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

const separatePath = (path?: string) => {
  if (!path) {
    return { name: "—", dir: "" }
  }
  const index = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"))
  if (index < 0) {
    return { name: path, dir: "/" }
  }
  return {
    name: path.slice(index + 1) || path,
    dir: path.slice(0, index + 1) || "/",
  }
}

const formatLocal = (value?: string) => {
  if (!value) {
    return "—"
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

const outputPath = (job: EncodeJob) =>
  job.output_path || [job.dst_dir, job.dst_name].filter(Boolean).join("/")

const rowError = (job: EncodeJob) => job.error_code || job.error || ""

const slotColor = (status: EncodeStatus | undefined, c: Palette) => {
  switch (status) {
    case "encoding":
      return c.indigo
    case "paused":
      return c.amberText
    case "downloading":
    case "uploading":
      return c.skyDot
    default:
      return "transparent"
  }
}

const MetaStat = (props: {
  label: string
  value: string
  palette: Palette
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
    <Text
      fontSize="12px"
      fontWeight="500"
      color={props.palette.text}
      css={ellipsis}
    >
      {props.value}
    </Text>
  </VStack>
)

const MetaDetail = (props: {
  label: string
  value: string
  palette: Palette
  mono?: boolean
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

interface FinishedSectionProps {
  jobs: () => EncodeJob[]
  total: () => number
  page: () => number
  onPageChange: (page: number) => void
  filterValue: () => string
  onFilterChange: (value: string) => void
  selected: () => Set<string>
  expanded: () => Set<string>
  onToggleSelected: (id: string, value: boolean) => void
  onToggleExpanded: (id: string) => void
  onRefresh: () => void
  refreshLoading: () => boolean
  onDeleteSelected: (ids: string[]) => void
  deleteSelectedLoading: () => boolean
  onDeleteOne: (id: string) => void
  deleteLoading: () => boolean
  onRetryOne: (id: string) => void
  retryLoading: () => boolean
  onClearFinished: () => void
  clearLoading: () => boolean
  adminControls?: boolean
  palette: Palette
}

const FinishedJobsSection = (props: FinishedSectionProps) => {
  const t = useT()
  const p = () => props.palette
  let resetFinishedPaginator: ((page?: number) => void) | undefined

  createEffect(() => {
    const current = props.page()
    if (resetFinishedPaginator) {
      resetFinishedPaginator(current)
    }
  })

  const visibleJobs = createMemo(() => props.jobs())
  const selectedInSection = createMemo(() =>
    visibleJobs().filter((job) => props.selected().has(job.id)),
  )
  const allSelected = createMemo(
    () =>
      visibleJobs().length > 0 &&
      visibleJobs().every((job) => props.selected().has(job.id)),
  )
  const isIndeterminate = createMemo(
    () =>
      visibleJobs().some((job) => props.selected().has(job.id)) &&
      !allSelected(),
  )
  const allExpanded = createMemo(
    () =>
      visibleJobs().length > 0 &&
      visibleJobs().every((job) => props.expanded().has(job.id)),
  )

  const selectAll = (value: boolean) => {
    for (const job of visibleJobs()) {
      props.onToggleSelected(job.id, value)
    }
  }

  return (
    <VStack
      w="$full"
      minW="0"
      alignItems="stretch"
      spacing="12px"
      p={{ "@initial": "14px", "@sm": "16px" }}
      bgColor={p().card}
      borderWidth="1px"
      borderColor={p().cardBorder}
      rounded="12px"
      shadow="$lg"
    >
      <HStack
        w="$full"
        alignItems="center"
        justifyContent="space-between"
        gap="8px"
        flexWrap="wrap"
      >
        <HStack spacing="8px" alignItems="center" flexWrap="wrap" minW="0">
          <Text
            as="h2"
            fontSize="12px"
            fontWeight="600"
            letterSpacing="0.05em"
            textTransform="uppercase"
            color={p().textSoft}
          >
            {t("manage.encode_admin.finished_jobs")}
          </Text>
        </HStack>
      </HStack>

      <Box
        w="$full"
        display="flex"
        flexWrap="wrap"
        alignItems="center"
        gap="8px"
        p="8px"
        rounded="8px"
        borderWidth="1px"
        borderColor={p().borderSoft}
        bgColor={p().actionBar}
      >
        <TaskButtonRow>
          <Show when={props.adminControls !== false}>
            <Box px="4px" title={t("manage.encode_admin.select_all")}>
              <Checkbox
                aria-label={t("manage.encode_admin.select_all")}
                disabled={visibleJobs().length === 0}
                checked={allSelected()}
                indeterminate={isIndeterminate()}
                onChange={(e: any) => selectAll(e.target.checked as boolean)}
              />
            </Box>
            <Button
              size="sm"
              colorScheme="danger"
              variant="outline"
              loading={props.clearLoading()}
              disabled={props.total() === 0}
              onClick={() => props.onClearFinished()}
            >
              {t("manage.encode_admin.clear_finished")}
            </Button>
            <Button
              size="sm"
              colorScheme="danger"
              loading={props.deleteSelectedLoading()}
              disabled={selectedInSection().length === 0}
              onClick={() =>
                props.onDeleteSelected(selectedInSection().map((job) => job.id))
              }
            >
              {t("manage.encode_admin.delete_selected")}
            </Button>
          </Show>
          <Button
            size="sm"
            colorScheme="neutral"
            disabled={visibleJobs().length === 0}
            onClick={() => {
              const target = !allExpanded()
              for (const job of visibleJobs()) {
                if (props.expanded().has(job.id) !== target) {
                  props.onToggleExpanded(job.id)
                }
              }
            }}
          >
            {allExpanded() ? t("tasks.fold_all") : t("tasks.expand_all")}
          </Button>
          <Button
            size="sm"
            colorScheme="accent"
            loading={props.refreshLoading()}
            onClick={() => props.onRefresh()}
          >
            {t("manage.encode_admin.refresh")}
          </Button>
        </TaskButtonRow>
        <Box ml={{ "@sm": "auto" }} w={{ "@initial": "$full", "@sm": "auto" }}>
          <Input
            width={{ "@initial": "$full", "@sm": "160px" }}
            aria-label={t("tasks.filter")}
            placeholder={t("tasks.filter")}
            value={props.filterValue()}
            onInput={(e: any) => {
              props.onFilterChange(e.target.value as string)
            }}
          />
        </Box>
      </Box>

      <VStack w="$full" alignItems="stretch" spacing="8px">
        <For each={visibleJobs()}>
          {(job) => {
            const source = separatePath(job.source_path)
            const expanded = () => props.expanded().has(job.id)
            return (
              <VStack
                w="$full"
                alignItems="stretch"
                spacing="0"
                p="10px"
                rounded="8px"
                borderWidth="1px"
                borderColor={statusBorderColor(
                  encodeStatusTone(job.status),
                  p(),
                )}
                bgColor={p().panel}
                title={t(STATUS_LABEL_KEY[job.status] ?? job.status)}
              >
                <Flex w="$full" alignItems="flex-start" gap="10px" minW="0">
                  <Show when={props.adminControls !== false}>
                    <Box pt="2px" flexShrink={0}>
                      <Checkbox
                        aria-label={t("manage.encode_admin.select_job", {
                          name: baseName(job.source_path),
                        })}
                        checked={props.selected().has(job.id)}
                        onChange={(e: any) =>
                          props.onToggleSelected(
                            job.id,
                            e.target.checked as boolean,
                          )
                        }
                      />
                    </Box>
                  </Show>
                  <VStack flex="1" minW="0" alignItems="stretch" spacing="6px">
                    <HStack
                      w="$full"
                      alignItems="center"
                      justifyContent="space-between"
                      gap="8px"
                      flexWrap="wrap"
                    >
                      <HStack
                        spacing="8px"
                        alignItems="center"
                        flexWrap="wrap"
                        minW="0"
                      >
                        <Text
                          fontSize="11px"
                          fontFamily="$mono"
                          color={p().subtle}
                          title={job.id}
                          css={ellipsis}
                        >
                          {job.id}
                        </Text>
                      </HStack>
                      <HStack spacing="6px" alignItems="center" flexShrink={0}>
                        <Show when={encodeRetryEligible(job.status)}>
                          <Button
                            size="xs"
                            colorScheme="accent"
                            loading={props.retryLoading()}
                            onClick={() => props.onRetryOne(job.id)}
                          >
                            {t("manage.encode_admin.retry")}
                          </Button>
                        </Show>
                        <Button
                          size="xs"
                          colorScheme="neutral"
                          aria-label={
                            expanded()
                              ? t("manage.encode_admin.hide_details")
                              : t("manage.encode_admin.show_details")
                          }
                          title={
                            expanded()
                              ? t("manage.encode_admin.hide_details")
                              : t("manage.encode_admin.show_details")
                          }
                          onClick={() => props.onToggleExpanded(job.id)}
                        >
                          <Text fontSize="11px">
                            {t("manage.encode_admin.details")}
                          </Text>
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
                      </HStack>
                    </HStack>

                    <VStack spacing="2px" alignItems="stretch" minW="0">
                      <Text
                        fontSize="12px"
                        fontWeight="500"
                        color={p().text}
                        title={job.source_path}
                        css={{ wordBreak: "break-all" }}
                      >
                        {source.name}
                      </Text>
                      <Show when={source.dir}>
                        <Text
                          fontSize="11px"
                          fontFamily="$mono"
                          color={p().subtle}
                          title={job.source_path}
                          css={ellipsis}
                        >
                          {source.dir}
                        </Text>
                      </Show>
                      <Text
                        fontSize="11px"
                        fontFamily="$mono"
                        color={p().muted}
                        title={outputPath(job)}
                        css={ellipsis}
                      >
                        {outputPath(job) || "—"}
                      </Text>
                    </VStack>

                    <Box
                      w="$full"
                      display="grid"
                      gridTemplateColumns="repeat(auto-fit, minmax(96px, 1fr))"
                      gap="10px"
                    >
                      <MetaStat
                        label={t("manage.encode_admin.progress")}
                        value={`${Math.round((job.progress ?? 0) * 100)}%`}
                        palette={p()}
                      />
                      <MetaStat
                        label={t("manage.encode_admin.speed")}
                        value={`${job.speed || "-"}${
                          job.eta > 0 ? ` · ${formatDuration(job.eta)}` : ""
                        }`}
                        palette={p()}
                      />
                    </Box>

                    <Show when={rowError(job)}>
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
                      >
                        <Text
                          fontSize="11px"
                          color="inherit"
                          css={{ wordBreak: "break-words" }}
                        >
                          {rowError(job)}
                        </Text>
                      </HStack>
                    </Show>

                    <Show when={expanded()}>
                      <Box
                        w="$full"
                        p="10px"
                        rounded="6px"
                        borderWidth="1px"
                        borderColor={p().cardBorder}
                        bgColor={p().panel}
                        css={{
                          display: "grid",
                          gridTemplateColumns:
                            "repeat(auto-fit, minmax(160px, 1fr))",
                          gap: "10px",
                        }}
                      >
                        <MetaDetail
                          label={t("manage.encode_admin.detail_id")}
                          value={job.id}
                          mono
                          palette={p()}
                        />
                        <MetaDetail
                          label={t("manage.encode_admin.detail_owner")}
                          value={job.owner_id || "—"}
                          mono
                          palette={p()}
                        />
                        <MetaDetail
                          label={t("manage.encode_admin.detail_created")}
                          value={formatLocal(job.created_at)}
                          palette={p()}
                        />
                        <MetaDetail
                          label={t("manage.encode_admin.detail_started")}
                          value={formatLocal(job.started_at)}
                          palette={p()}
                        />
                        <MetaDetail
                          label={t("manage.encode_admin.detail_finished")}
                          value={formatLocal(job.finished_at)}
                          palette={p()}
                        />
                        <Show when={job.error_code || job.error}>
                          <MetaDetail
                            label={t("manage.encode_admin.detail_error")}
                            value={`${job.error_code ?? ""}${
                              job.error ? `: ${job.error}` : ""
                            }`}
                            danger
                            palette={p()}
                          />
                        </Show>
                      </Box>
                    </Show>
                  </VStack>
                </Flex>
              </VStack>
            )
          }}
        </For>
        <Show when={props.total() === 0}>
          <Text fontSize="12px" color={p().muted} px="12px" py="12px">
            {t("manage.encode_admin.empty")}
          </Text>
        </Show>
      </VStack>

      <Paginator
        total={props.total()}
        defaultPageSize={finishedPageSize}
        setResetCallback={(callback) => {
          resetFinishedPaginator = callback
        }}
        onChange={(page) => {
          props.onPageChange(page)
        }}
      />
    </VStack>
  )
}

const Encode = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.encode_jobs")
  const isAdmin = () => UserMethods.is_admin(me())
  const { colorMode } = useColorMode()
  const p = createMemo<Palette>(() =>
    colorMode() === "light" ? lightPalette : darkPalette,
  )
  const cssVars = () => taskCssVars(p())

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

  const [loading, setLoading] = createSignal(false)
  const [, getOverview] = useFetch((): PResp<EncodeOverview> =>
    r.get("/admin/encode/overview"),
  )
  const fetchActiveJobs = () =>
    r.get(encodeJobsPath(isAdmin(), "active")) as unknown as Resp<EncodeJob[]>
  const fetchFinishedJobs = (page: number, q: string) =>
    r.get(
      encodeJobsPath(isAdmin(), "finished", {
        page,
        pageSize: finishedPageSize,
        q: q.trim() || undefined,
      }),
    ) as unknown as Resp<FinishedJobsResponse>

  const [jobs, setJobs] = createStore<Record<string, EncodeJob>>({})
  const [order, setOrder] = createSignal<string[]>([])
  const [overview, setOverview] = createSignal<EncodeOverview | null>(null)
  const [selected, setSelected] = createSignal<Set<string>>(new Set())
  const [expanded, setExpanded] = createSignal<Set<string>>(new Set())
  const [activePage, setActivePage] = createSignal(1)
  const [finishedPage, setFinishedPage] = createSignal(1)
  const [finishedTotal, setFinishedTotal] = createSignal(0)
  const [finishedFilter, setFinishedFilter] = createSignal("")
  const [bulkLoading, setBulkLoading] = createSignal(false)
  // One warning per job when the server had to fall back from NVENC to CPU.
  const fallbackWarned = new Set<string>()

  let resetActivePaginator: (() => void) | undefined
  const resetActivePage = () => {
    resetActivePaginator?.()
    setActivePage(1)
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false
  let pollDelayMs = encodePollDelay(0)
  // Bumped whenever the requested finished page/filter changes or an action
  // asks for a forced refresh; the in-flight refresh loop re-runs once if the
  // version changed underneath it.
  let queryVersion = 0

  const refresh = async (): Promise<{ ok: boolean; activeCount: number }> => {
    // Start overview together; overview never blocks the job list.
    // Non-admin never calls overview; it stays null and counts fall back to
    // the active job list.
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
      const [activeResp, finishedResp] = await Promise.all([
        fetchActiveJobs(),
        fetchFinishedJobs(finishedPage(), finishedFilter()),
      ])
      let activeJobs: EncodeJob[] = Object.values(jobs).filter((job) =>
        isActive(job.status),
      )
      let finishedJobs: EncodeJob[] = Object.values(jobs).filter(
        (job) => !isActive(job.status),
      )
      let total = finishedTotal()
      let activeOK = false
      let finishedOK = false
      handleResp(
        activeResp,
        (data) => {
          activeJobs = data ?? []
          activeOK = true
        },
        undefined,
        true,
        false,
      )
      handleResp(
        finishedResp,
        (data) => {
          if (Array.isArray(data)) {
            finishedJobs = data
            total = data.length
          } else {
            finishedJobs = data?.items ?? []
            total = data?.total ?? finishedJobs.length
          }
          finishedOK = true
        },
        undefined,
        true,
        false,
      )
      const incoming = [...activeJobs, ...finishedJobs]
      const ids = new Set(incoming.map((job) => job.id))
      const next: Record<string, EncodeJob> = {}
      for (const job of incoming) {
        next[job.id] = job
      }
      setJobs(reconcile(next))
      for (const job of activeJobs) {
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
      setOrder((prev) => orderActiveEncodeJobIds(prev, activeJobs))
      setSelected((prev) => new Set([...prev].filter((id) => ids.has(id))))
      setExpanded((prev) => new Set([...prev].filter((id) => ids.has(id))))
      setFinishedTotal(total)
      const maxPage = Math.max(1, Math.ceil(total / finishedPageSize))
      if (finishedPage() > maxPage) {
        setFinishedPage(maxPage)
        queryVersion++
      }
      activeCount = activeJobs.length
      ok = activeResp.code === 200 && finishedResp.code === 200
      if (!activeOK) {
        ok = false
      }
      if (!finishedOK) {
        ok = false
      }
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
    // Even with no active jobs the page polls slowly: a batch submitted
    // elsewhere can create pending jobs that must appear without a refresh.
    timer = setTimeout(() => {
      if (typeof document !== "undefined" && document.hidden) return
      void runRefresh()
    }, pollDelayMs)
  }

  const refreshRunner = createCoalescedRunner(async () => {
    try {
      for (;;) {
        const seenVersion = queryVersion
        setLoading(true)
        try {
          const result = await refresh()
          if (result.ok) {
            pollDelayMs = encodePollDelay(result.activeCount)
          }
        } finally {
          setLoading(false)
        }
        if (disposed || seenVersion === queryVersion) break
      }
    } finally {
      schedule()
    }
  })

  const runRefresh = (): Promise<void> => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    return refreshRunner()
  }

  const forceRefresh = (): Promise<void> => {
    queryVersion++
    return runRefresh()
  }

  let filterDebounce: ReturnType<typeof setTimeout> | undefined
  const changeFinishedFilter = (value: string) => {
    setFinishedFilter(value)
    if (filterDebounce !== undefined) {
      clearTimeout(filterDebounce)
    }
    filterDebounce = setTimeout(() => {
      filterDebounce = undefined
      setFinishedPage(1)
      queryVersion++
      void runRefresh()
    }, 250)
  }

  const changeFinishedPage = (page: number) => {
    setFinishedPage(page)
    queryVersion++
    void runRefresh()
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
    if (filterDebounce !== undefined) {
      clearTimeout(filterDebounce)
      filterDebounce = undefined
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
  const [retryLoading, retryJob] = useFetch(
    (job_id: string): PResp<EncodeJob> =>
      r.post(isAdmin() ? "/admin/encode/retry" : "/fs/encode/retry", {
        job_id,
      }),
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
        void forceRefresh()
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
    await forceRefresh()
  }

  const resumeAllPaused = () =>
    void runBulk(pausedIds(), resumeJob, "manage.encode_admin.bulk_resumed")

  const cancelAllPaused = () => {
    if (!window.confirm(t("manage.encode_admin.confirm_cancel_paused"))) {
      return
    }
    void runBulk(pausedIds(), cancelJob, "manage.encode_admin.bulk_cancelled")
  }

  const retryOne = async (id: string) => {
    const resp = await retryJob(id)
    handleResp(
      resp,
      () => {
        notify.success(t("manage.encode_admin.retried"))
        void forceRefresh()
      },
      (message) => {
        notify.error(`${t("manage.encode_admin.retry_failed")}: ${message}`)
      },
      true,
      false,
    )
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
        void forceRefresh()
      },
      () => notify.error(t("manage.encode_admin.delete_failed")),
    )
  }

  const confirmDeleteJobs = (ids: string[], message: string) => {
    if (ids.length === 0) return
    if (!window.confirm(message)) return
    void deleteJobs(ids)
  }

  const onClearFinished = async () => {
    if (!window.confirm(t("manage.encode_admin.confirm_clear_finished"))) {
      return
    }
    const resp = await clearFinished()
    handleResp(
      resp,
      (data) => {
        notify.success(
          t("manage.encode_admin.cleared", { count: data?.deleted ?? 0 }),
        )
        void forceRefresh()
      },
      () => notify.error(t("manage.encode_admin.delete_failed")),
    )
  }

  const finishedJobs = createMemo(() =>
    Object.values(jobs)
      .filter((job) => !isActive(job.status))
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
  )

  return (
    <Box
      w="$full"
      maxW="1152px"
      mx="auto"
      style={cssVars() as any}
      css={{
        "& .hope-input": {
          height: "36px",
          minHeight: "36px",
          padding: "0 10px",
          fontSize: "12px",
          borderRadius: "8px",
          backgroundColor: "var(--eb-input)",
          border: "1px solid var(--eb-border)",
          color: "var(--eb-text)",
        },
        "& .hope-input:focus": {
          borderColor: "var(--eb-indigo)",
        },
        "& .hope-select__trigger": {
          height: "36px",
          minHeight: "36px",
          padding: "0 10px",
          fontSize: "12px",
          fontWeight: 500,
          borderRadius: "8px",
          backgroundColor: "var(--eb-input)",
          border: "1px solid var(--eb-border)",
          color: "var(--eb-text)",
        },
        "& .hope-checkbox__label": {
          fontSize: "12px",
          fontWeight: 500,
          color: "var(--eb-text-soft)",
        },
      }}
    >
      <VStack w="$full" alignItems="stretch" spacing="14px">
        <VStack
          w="$full"
          minW="0"
          alignItems="stretch"
          spacing="12px"
          p={{ "@initial": "14px", "@sm": "16px" }}
          bgColor={p().card}
          borderWidth="1px"
          borderColor={p().cardBorder}
          rounded="12px"
          shadow="$lg"
        >
          <HStack
            w="$full"
            alignItems="center"
            justifyContent="space-between"
            gap="8px"
            flexWrap="wrap"
          >
            <HStack spacing="8px" alignItems="center" flexWrap="wrap" minW="0">
              <Text
                as="h2"
                fontSize="12px"
                fontWeight="600"
                letterSpacing="0.05em"
                textTransform="uppercase"
                color={p().textSoft}
              >
                {t("manage.encode_admin.active_jobs")}
              </Text>
              <Show when={summaryText()}>
                <Text fontSize="11px" color={p().muted} title={pendingDetail()}>
                  {summaryText()}
                </Text>
              </Show>
            </HStack>
            <Show when={showSlots()}>
              <HStack spacing="8px" alignItems="center" flexWrap="wrap">
                <Text fontSize="11px" color={p().muted}>
                  {t("manage.encode_admin.slots", {
                    used: Math.min(occupied(), capacity()),
                    capacity: capacity(),
                  })}
                </Text>
                <HStack spacing="4px" alignItems="center">
                  <For each={slotDots()}>
                    {(index) => {
                      const status = () => slotOccupants()[index]
                      return (
                        <Box
                          w="10px"
                          h="10px"
                          rounded="$full"
                          bgColor={slotColor(status(), p())}
                          borderWidth={status() ? "0" : "1px"}
                          borderColor={p().border}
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
            <HStack
              w="$full"
              spacing="8px"
              alignItems="flex-start"
              px="12px"
              py="8px"
              rounded="8px"
              borderWidth="1px"
              borderColor={p().amberBorder}
              bgColor={p().amberBg}
              color={p().amberText}
              flexWrap="wrap"
              role="alert"
            >
              <Text
                fontSize="11px"
                color="inherit"
                lineHeight="1.6"
                flex="1 1 180px"
                minW="0"
              >
                {t("manage.encode_admin.paused_banner", {
                  paused: pausedCount(),
                  pending: pendingCount(),
                })}
              </Text>
              <HStack spacing="6px" alignItems="center" flexWrap="wrap">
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
            </HStack>
          </Show>

          <Box
            w="$full"
            display="flex"
            flexWrap="wrap"
            alignItems="center"
            gap="8px"
            p="8px"
            rounded="8px"
            borderWidth="1px"
            borderColor={p().borderSoft}
            bgColor={p().actionBar}
          >
            <TaskButtonRow>
              <Show when={isAdmin()}>
                <Box px="4px" title={t("manage.encode_admin.select_all")}>
                  <Checkbox
                    aria-label={t("manage.encode_admin.select_all")}
                    disabled={activeFilteredIds().length === 0}
                    checked={allSelected()}
                    indeterminate={isIndeterminate()}
                    onChange={(e: any) =>
                      toggleSelectAll(e.target.checked as boolean)
                    }
                  />
                </Box>
              </Show>
              <Show when={isAdmin() && pauseSupported()}>
                <Button
                  size="sm"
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
                  size="sm"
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
                  size="sm"
                  colorScheme="danger"
                  loading={bulkLoading()}
                  disabled={bulkLoading() || selectedActiveIds().length === 0}
                  onClick={() => {
                    const ids = selectedActiveIds()
                    if (
                      !window.confirm(
                        t("manage.encode_admin.confirm_cancel_selected", {
                          count: ids.length,
                        }),
                      )
                    ) {
                      return
                    }
                    void runBulk(
                      ids,
                      cancelJob,
                      "manage.encode_admin.bulk_cancelled",
                    )
                  }}
                >
                  {t("manage.encode_admin.cancel_selected")}
                </Button>
              </Show>
              <Button
                size="sm"
                colorScheme="neutral"
                disabled={activeFilteredIds().length === 0}
                onClick={toggleExpandAll}
              >
                {allActiveExpanded()
                  ? t("tasks.fold_all")
                  : t("tasks.expand_all")}
              </Button>
              <Button
                size="sm"
                colorScheme="accent"
                loading={loading()}
                onClick={() => void forceRefresh()}
              >
                {t("manage.encode_admin.refresh")}
              </Button>
            </TaskButtonRow>
            <Box
              ml={{ "@sm": "auto" }}
              w={{ "@initial": "$full", "@sm": "auto" }}
            >
              <Input
                aria-label={t("manage.encode_admin.filter_active")}
                placeholder={t("tasks.filter")}
                value={filterValue()}
                onInput={(e: any) => {
                  setFilterValue(e.target.value as string)
                  resetActivePage()
                }}
                invalid={filterFailed()}
                width={{ "@initial": "$full", "@sm": "160px" }}
              />
            </Box>
          </Box>

          <Show
            when={activeFilteredIds().length > 0}
            fallback={
              <Text fontSize="12px" color={p().muted} p="2px">
                {filterValue()
                  ? t("manage.encode_admin.active_empty_filter")
                  : t("manage.encode_admin.active_empty")}
              </Text>
            }
          >
            <VStack w="$full" alignItems="stretch" spacing="8px">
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
                onChange={(page) => {
                  setActivePage(page)
                }}
              />
            </VStack>
          </Show>
        </VStack>

        <FinishedJobsSection
          jobs={finishedJobs}
          total={finishedTotal}
          page={finishedPage}
          onPageChange={changeFinishedPage}
          filterValue={finishedFilter}
          onFilterChange={changeFinishedFilter}
          selected={selected}
          expanded={expanded}
          onToggleSelected={toggleSelected}
          onToggleExpanded={toggleExpanded}
          onRefresh={() => void forceRefresh()}
          refreshLoading={() => loading()}
          onDeleteSelected={(ids) =>
            confirmDeleteJobs(
              ids,
              t("manage.encode_admin.confirm_delete_selected", {
                count: ids.length,
              }),
            )
          }
          deleteSelectedLoading={() => !!deleteLoading()}
          onDeleteOne={(id) =>
            confirmDeleteJobs([id], t("manage.encode_admin.confirm_delete_job"))
          }
          deleteLoading={() => !!deleteLoading()}
          onRetryOne={(id) => void retryOne(id)}
          retryLoading={() => !!retryLoading()}
          onClearFinished={() => void onClearFinished()}
          clearLoading={() => !!clearLoading()}
          adminControls={isAdmin()}
          palette={p()}
        />
      </VStack>
    </Box>
  )
}
export default Encode

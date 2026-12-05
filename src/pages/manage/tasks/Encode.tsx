import {
  Badge,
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
import { Paginator } from "~/components"
import { useFetch, useManageTitle, useT } from "~/hooks"
import { formatDuration, PEmptyResp, PResp } from "~/types"
import { handleResp, notify, r } from "~/utils"

interface EncodeJob {
  id: string
  owner_id?: string
  status: string
  source_path: string
  dst_dir?: string
  dst_name?: string
  output_path?: string
  profile: unknown
  threads_requested?: number
  threads_effective?: number
  progress: number
  speed?: string
  eta: number
  error_code?: string
  error?: string
  source_outcome?: string
  created_at: string
  started_at?: string
  finished_at?: string
}

const activeStatuses = ["pending", "downloading", "encoding", "uploading"]
const isActive = (status: string) => activeStatuses.includes(status)
const pageSize = 20

const statusColor = (
  status: string,
): "neutral" | "info" | "warning" | "success" | "danger" => {
  switch (status) {
    case "pending":
      return "neutral"
    case "downloading":
    case "uploading":
      return "info"
    case "encoding":
      return "warning"
    case "completed":
    case "done":
      return "success"
    case "failed":
    case "cancelled":
    case "canceled":
      return "danger"
    default:
      return "neutral"
  }
}

type SortKey = "created_at" | "status" | "progress"
type SectionKind = "active" | "finished"

interface SectionProps {
  title: string
  jobs: () => EncodeJob[]
  kind: SectionKind
  selected: () => Set<string>
  expanded: () => Set<string>
  sortKey: () => SortKey
  sortReverse: () => boolean
  onSort: (key: SortKey) => void
  onToggleSelected: (id: string, value: boolean) => void
  onToggleExpanded: (id: string) => void
  onRefresh: () => void
  refreshLoading: () => boolean
  onOperateSelected: (ids: string[]) => void
  operateLoading: () => boolean
  onCancelOne: (id: string) => void
  cancelLoading: () => boolean
  onDeleteOne: (id: string) => void
  deleteLoading: () => boolean
  onClearFinished?: () => void
  clearLoading?: () => boolean
}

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

const outputPath = (job: EncodeJob) =>
  job.output_path || [job.dst_dir, job.dst_name].filter(Boolean).join("/")
const pathText = (value?: string) => value || "-"

const EncodeJobsSection = (props: SectionProps) => {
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
    const start = (page() - 1) * pageSize
    return filtered().slice(start, start + pageSize)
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
      <Heading size="lg">{props.title}</Heading>
      <HStack gap="$2" flexWrap="wrap">
        <Show when={props.kind === "finished"}>
          <Button
            colorScheme="accent"
            loading={props.refreshLoading()}
            onClick={() => props.onRefresh()}
          >
            {t("global.refresh")}
          </Button>
          <Show when={props.onClearFinished}>
            <Button
              colorScheme="danger"
              loading={props.clearLoading?.() ?? false}
              disabled={filtered().length === 0}
              onClick={() => props.onClearFinished?.()}
            >
              {t("manage.encode_admin.clear_finished")}
            </Button>
          </Show>
        </Show>
        <Button
          colorScheme="warning"
          loading={props.operateLoading()}
          disabled={selectedInSection().length === 0}
          onClick={() =>
            props.onOperateSelected(selectedInSection().map((job) => job.id))
          }
        >
          {props.kind === "active"
            ? t("tasks.cancel_selected")
            : t("tasks.delete_selected")}
        </Button>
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
          <HStack w="2rem">
            <Checkbox
              disabled={filtered().length === 0}
              checked={allSelected()}
              indeterminate={isIndeterminate()}
              onChange={(e: any) => selectAll(e.target.checked as boolean)}
            />
          </HStack>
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
                  <Show
                    when={props.kind === "active"}
                    fallback={
                      <Button
                        size="xs"
                        colorScheme="danger"
                        loading={props.deleteLoading()}
                        onClick={() => props.onDeleteOne(job.id)}
                      >
                        {t("manage.encode_admin.delete")}
                      </Button>
                    }
                  >
                    <Button
                      size="xs"
                      colorScheme="danger"
                      loading={props.cancelLoading()}
                      onClick={() => props.onCancelOne(job.id)}
                    >
                      {t("manage.encode_admin.cancel")}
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
        defaultPageSize={pageSize}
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

  const [loading, get] = useFetch((): PResp<EncodeJob[]> =>
    r.get("/admin/encode/jobs"),
  )
  const [jobs, setJobs] = createSignal<EncodeJob[]>([])
  const [selected, setSelected] = createSignal<Set<string>>(new Set())
  const [expanded, setExpanded] = createSignal<Set<string>>(new Set())
  const [sortKey, setSortKey] = createSignal<SortKey>("created_at")
  const [sortReverse, setSortReverse] = createSignal(false)

  const pruneToExisting = (current: Set<string>) => {
    const ids = new Set(jobs().map((job) => job.id))
    return new Set([...current].filter((id) => ids.has(id)))
  }

  const refresh = async () => {
    const resp = await get()
    handleResp(resp, (data) => {
      setJobs(data ?? [])
      setSelected((prev) => pruneToExisting(prev))
      setExpanded((prev) => pruneToExisting(prev))
    })
  }
  refresh()
  const interval = setInterval(refresh, 3000)
  onCleanup(() => clearInterval(interval))

  const [cancelLoading, cancel] = useFetch((job_id: string): PEmptyResp =>
    r.post("/admin/encode/cancel", { job_id }),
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
  const [operateLoading, setOperateLoading] = createSignal(false)

  const notifyIndividualError = (msg: Record<string, string>) => {
    Object.entries(msg).forEach(([key, value]) => {
      notify.error(`${key}: ${value}`)
    })
  }

  const cancelJob = async (id: string) => {
    const resp = await cancel(id)
    handleResp(
      resp,
      () => {
        notify.success(t("manage.encode_admin.cancelled"))
        refresh()
      },
      () => notify.error(t("manage.encode_admin.cancel_failed")),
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
        refresh()
      },
      () => notify.error(t("manage.encode_admin.delete_failed")),
    )
  }

  const operateSelected = async (kind: SectionKind, ids: string[]) => {
    if (kind === "finished") {
      await deleteJobs(ids)
      return
    }
    setOperateLoading(true)
    const errors: Record<string, string> = {}
    for (const id of ids) {
      const resp = await cancel(id)
      if (resp.code !== 200) {
        errors[id] = resp.message
      }
    }
    setOperateLoading(false)
    notifyIndividualError(errors)
    refresh()
  }

  const onClearFinished = async () => {
    const resp = await clearFinished()
    handleResp(
      resp,
      (data) => {
        notify.success(
          t("manage.encode_admin.cleared", { count: data?.deleted ?? 0 }),
        )
        refresh()
      },
      () => notify.error(t("manage.encode_admin.delete_failed")),
    )
  }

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

  const activeJobs = createMemo(() =>
    jobs()
      .filter((job) => isActive(job.status))
      .sort(sorter),
  )
  const finishedJobs = createMemo(() =>
    jobs()
      .filter((job) => !isActive(job.status))
      .sort(sorter),
  )

  const sectionProps = (
    kind: SectionKind,
    list: () => EncodeJob[],
  ): SectionProps => ({
    title:
      kind === "active"
        ? t("manage.encode_admin.active_jobs")
        : t("manage.encode_admin.finished_jobs"),
    jobs: list,
    kind,
    selected,
    expanded,
    sortKey,
    sortReverse,
    onSort,
    onToggleSelected: toggleSelected,
    onToggleExpanded: toggleExpanded,
    onRefresh: () => void refresh(),
    refreshLoading: () => !!loading(),
    onOperateSelected: (ids) => void operateSelected(kind, ids),
    operateLoading: () =>
      kind === "active" ? operateLoading() : !!deleteLoading(),
    onCancelOne: (id) => void cancelJob(id),
    cancelLoading: () => !!cancelLoading(),
    onDeleteOne: (id) => void deleteJobs([id]),
    deleteLoading: () => !!deleteLoading(),
    onClearFinished:
      kind === "finished" ? () => void onClearFinished() : undefined,
    clearLoading: kind === "finished" ? () => !!clearLoading() : undefined,
  })

  return (
    <VStack w="$full" alignItems="start" spacing="$4">
      <VStack w="$full" alignItems="start" spacing="$1">
        <Heading size="xl">{t("manage.encode_admin.title")}</Heading>
        <Text fontSize="$sm" color="$neutral11">
          {t("manage.encode_admin.desc")}
        </Text>
      </VStack>
      <EncodeJobsSection {...sectionProps("active", activeJobs)} />
      <EncodeJobsSection {...sectionProps("finished", finishedJobs)} />
    </VStack>
  )
}

export default Encode

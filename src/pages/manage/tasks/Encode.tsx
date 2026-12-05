import { Badge, Button, HStack, Heading, Text, VStack } from "@hope-ui/solid"
import { createSignal, For, onCleanup, Show } from "solid-js"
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

const Encode = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.encode_jobs")

  const [loading, get] = useFetch((): PResp<EncodeJob[]> =>
    r.get("/admin/encode/jobs"),
  )
  const [jobs, setJobs] = createSignal<EncodeJob[]>([])
  const refresh = async () => {
    const resp = await get()
    handleResp(resp, (data) => setJobs(data ?? []))
  }
  refresh()
  const interval = setInterval(refresh, 3000)
  onCleanup(() => clearInterval(interval))

  const [cancelLoading, cancel] = useFetch((job_id: string): PEmptyResp =>
    r.post("/admin/encode/cancel", { job_id }),
  )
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

  const isActive = (status: string) => activeStatuses.includes(status)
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

  return (
    <VStack w="$full" alignItems="start" spacing="$2">
      <Heading size="lg">{t("manage.encode_admin.title")}</Heading>
      <Text fontSize="$sm" color="$neutral11">
        {t("manage.encode_admin.desc")}
      </Text>
      <Button
        colorScheme="accent"
        loading={loading()}
        onClick={() => refresh()}
      >
        {t("manage.encode_admin.refresh")}
      </Button>
      <Show
        when={jobs().length > 0}
        fallback={
          <Text color="$neutral11">{t("manage.encode_admin.empty")}</Text>
        }
      >
        <VStack
          w={{ "@initial": "1200px", "@lg": "$full" }}
          overflowX="auto"
          shadow="$md"
          rounded="$lg"
          spacing="$1"
          p="$1"
        >
          <HStack w="$full" minW="1400px" spacing="$2" p="$2">
            <Text w="14rem" {...headerProps}>
              ID
            </Text>
            <Text w="7rem" {...headerProps}>
              {t("manage.encode_admin.status")}
            </Text>
            <Text w="20rem" {...headerProps}>
              {t("manage.encode_admin.source")}
            </Text>
            <Text w="20rem" {...headerProps}>
              {t("manage.encode_admin.output")}
            </Text>
            <Text w="7rem" {...headerProps}>
              {t("manage.encode_admin.progress")}
            </Text>
            <Text w="10rem" {...headerProps}>
              {t("manage.encode_admin.speed")}
            </Text>
            <Text w="14rem" {...headerProps}>
              {t("manage.encode_admin.error")}
            </Text>
            <Text w="7rem" {...headerProps}>
              {t("manage.encode_admin.actions")}
            </Text>
          </HStack>
          <For each={jobs()}>
            {(job) => (
              <HStack
                w="$full"
                minW="1400px"
                spacing="$2"
                p="$2"
                alignItems="center"
                borderTopWidth="1px"
                borderColor="$neutral4"
              >
                <Text
                  w="14rem"
                  fontFamily="$mono"
                  title={job.id}
                  {...cellProps}
                >
                  {job.id}
                </Text>
                <HStack w="7rem">
                  <Badge colorScheme={statusColor(job.status)}>
                    {job.status}
                  </Badge>
                </HStack>
                <Text
                  w="20rem"
                  title={pathText(job.source_path)}
                  {...cellProps}
                >
                  {pathText(job.source_path)}
                </Text>
                <Text
                  w="20rem"
                  title={pathText(outputPath(job))}
                  {...cellProps}
                >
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
                  w="14rem"
                  color={job.error || job.error_code ? "$danger11" : undefined}
                  title={job.error || job.error_code || ""}
                  {...cellProps}
                >
                  {pathText(job.error || job.error_code)}
                </Text>
                <HStack w="7rem">
                  <Show when={isActive(job.status)} fallback={<Text>-</Text>}>
                    <Button
                      size="xs"
                      colorScheme="danger"
                      loading={cancelLoading()}
                      onClick={() => cancelJob(job.id)}
                    >
                      {t("manage.encode_admin.cancel")}
                    </Button>
                  </Show>
                </HStack>
              </HStack>
            )}
          </For>
        </VStack>
      </Show>
    </VStack>
  )
}

export default Encode

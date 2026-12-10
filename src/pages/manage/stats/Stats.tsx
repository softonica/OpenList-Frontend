import {
  Badge,
  Box,
  Grid,
  GridItem,
  Heading,
  HStack,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  VStack,
  useColorModeValue,
} from "@hope-ui/solid"
import { createMemo, createResource, For, Show } from "solid-js"
import { useManageTitle, useT } from "~/hooks"
import { r } from "~/utils"
import { getFileSize } from "~/utils"

type Overview = {
  users: number
  shares: number
  active_shares: number
  total_accesses: number
  today: {
    day: string
    downloads: number
    bandwidth_bytes: number
    rate_limit_hits: number
    quota_hits: number
  }
}
type TrafficDay = {
  date: string
  bandwidth_bytes: number
  downloads: number
  rate_limit_hits: number
  quota_hits: number
}
type TopShare = {
  id: string
  accessed: number
  max_accessed: number
  disabled: boolean
  remark: string
}

const get = async <T,>(path: string): Promise<T> => {
  const resp: any = await r.get(path)
  return resp.data as T
}

const Card = (props: {
  label: string
  value: string
  sub?: string
  tone?: string
}) => (
  <VStack
    alignItems="flex-start"
    p="$4"
    borderRadius="$lg"
    borderWidth="1px"
    borderColor="$neutral6"
    bg={useColorModeValue("$neutral1", "$neutral2")()}
    spacing="$1"
    minW="0"
  >
    <Text fontSize="$sm" color="$neutral10" fontWeight="$semibold">
      {props.label}
    </Text>
    <Heading size="xl" color={props.tone ?? "$text"}>
      {props.value}
    </Heading>
    <Show when={props.sub}>
      <Text fontSize="$xs" color="$neutral9">
        {props.sub}
      </Text>
    </Show>
  </VStack>
)

const Stats = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.stats")
  const [overview] = createResource<Overview>(() =>
    get<Overview>("/admin/stats/overview"),
  )
  const [traffic] = createResource<TrafficDay[]>(() =>
    get<{ days: TrafficDay[] }>("/admin/stats/traffic?days=14").then(
      (r) => r.days,
    ),
  )
  const [top] = createResource<TopShare[]>(() =>
    get<{ shares: TopShare[] }>("/admin/stats/top-shares?limit=10").then(
      (r) => r.shares,
    ),
  )

  const maxBw = createMemo(() => {
    const days = traffic() ?? []
    let m = 0
    for (const d of days) if (d.bandwidth_bytes > m) m = d.bandwidth_bytes
    return m || 1
  })

  return (
    <VStack w="$full" alignItems="stretch" spacing="$5">
      <Heading size="lg">{t("manage.stats.overview")}</Heading>
      <Grid
        gap="$3"
        templateColumns={{
          "@initial": "1fr",
          "@sm": "repeat(2, 1fr)",
          "@md": "repeat(4, 1fr)",
        }}
      >
        <Card
          label={t("manage.stats.total_users")}
          value={String(overview()?.users ?? "—")}
        />
        <Card
          label={t("manage.stats.total_shares")}
          value={String(overview()?.shares ?? "—")}
          sub={`${overview()?.active_shares ?? 0} ${t("manage.stats.active")}`}
        />
        <Card
          label={t("manage.stats.total_accesses")}
          value={String(overview()?.total_accesses ?? "—")}
        />
        <Card
          label={t("manage.stats.downloads_today")}
          value={String(overview()?.today?.downloads ?? 0)}
        />
        <Card
          label={t("manage.stats.bandwidth_today")}
          value={getFileSize(overview()?.today?.bandwidth_bytes ?? 0)}
        />
        <Card
          label={t("manage.stats.rate_limit_hits")}
          value={String(overview()?.today?.rate_limit_hits ?? 0)}
          tone="$danger10"
        />
        <Card
          label={t("manage.stats.quota_hits")}
          value={String(overview()?.today?.quota_hits ?? 0)}
          tone="$warn10"
        />
        <Card
          label={t("manage.stats.today")}
          value={overview()?.today?.day ?? "—"}
        />
      </Grid>

      <Box>
        <Heading size="sm" mb="$3">
          {t("manage.stats.traffic_14_days")}
        </Heading>
        <VStack
          alignItems="stretch"
          spacing="$1"
          p="$4"
          borderRadius="$lg"
          borderWidth="1px"
          borderColor="$neutral6"
          bg={useColorModeValue("$neutral1", "$neutral2")()}
        >
          <Show
            when={maxBw() > 1}
            fallback={
              <Text color="$neutral10">{t("manage.stats.no_data")}</Text>
            }
          >
            <For each={traffic()}>
              {(d) => (
                <HStack spacing="$2" alignItems="center" w="$full">
                  <Text
                    w="84px"
                    fontSize="$xs"
                    color="$neutral9"
                    flexShrink="0"
                  >
                    {d.date.slice(4, 6)}/{d.date.slice(6, 8)}
                  </Text>
                  <Box
                    h="$4"
                    borderRadius="$sm"
                    bg={useColorModeValue("$info9", "$info7")()}
                    w={`${(d.bandwidth_bytes / maxBw()) * 100}%`}
                    minW="2px"
                  />
                  <Text
                    fontSize="$xs"
                    color="$neutral10"
                    w="90px"
                    textAlign="right"
                    flexShrink="0"
                  >
                    {getFileSize(d.bandwidth_bytes)}
                  </Text>
                </HStack>
              )}
            </For>
          </Show>
        </VStack>
      </Box>

      <Box>
        <Heading size="sm" mb="$3">
          {t("manage.stats.top_shares")}
        </Heading>
        <Table highlightOnHover>
          <Thead>
            <Tr>
              <Th>{t("manage.stats.share_id")}</Th>
              <Th numeric>{t("manage.stats.accessed")}</Th>
              <Th>{t("manage.stats.status")}</Th>
              <Th>{t("manage.stats.remark")}</Th>
            </Tr>
          </Thead>
          <Tbody>
            <For
              each={top()}
              fallback={
                <Tr>
                  <Td colspan={4}>
                    <Text color="$neutral10">{t("manage.stats.no_data")}</Text>
                  </Td>
                </Tr>
              }
            >
              {(s) => (
                <Tr>
                  <Td fontFamily="$mono" fontSize="$sm">
                    {s.id}
                  </Td>
                  <Td numeric>{s.accessed}</Td>
                  <Td>
                    <Badge colorScheme={s.disabled ? "neutral" : "success"}>
                      {t(
                        s.disabled
                          ? "shares.status_list.disabled"
                          : "shares.status_list.work",
                      )}
                    </Badge>
                  </Td>
                  <Td
                    maxW="240px"
                    css={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {s.remark || "—"}
                  </Td>
                </Tr>
              )}
            </For>
          </Tbody>
        </Table>
      </Box>
    </VStack>
  )
}

export default Stats

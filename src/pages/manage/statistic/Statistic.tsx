import {
  Badge,
  Box,
  Button,
  Grid,
  Heading,
  HStack,
  Text,
  VStack,
  useColorModeValue,
} from "@hope-ui/solid"
import { createMemo, createSignal, onMount, Show } from "solid-js"
import { useFetch, useManageTitle, useT } from "~/hooks"
import { PResp } from "~/types"
import { getFileSize, handleRespWithoutNotify, r } from "~/utils"

type StorageResp = {
  used_bytes: number
  quota_bytes: number
  bandwidth_used_bytes?: number
  bandwidth_limit_bytes?: number
}

const Card = (props: { label: string; value: string; sub?: string }) => (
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
    <Heading size="xl">{props.value}</Heading>
    <Show when={props.sub}>
      <Text fontSize="$xs" color="$neutral9">
        {props.sub}
      </Text>
    </Show>
  </VStack>
)

const Statistic = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.statistic")

  const [storage, setStorage] = createSignal<StorageResp>({
    used_bytes: 0,
    quota_bytes: 0,
  })
  const [loading, loadStorage] = useFetch((): PResp<StorageResp> =>
    r.get("/me/storage"),
  )
  const refresh = async () => {
    handleRespWithoutNotify(await loadStorage(), setStorage)
  }
  onMount(refresh)

  const unlimited = createMemo(() => storage().quota_bytes <= 0)
  const percent = createMemo(() => {
    const q = storage().quota_bytes
    if (q <= 0) return 0
    return Math.min(100, Math.round((storage().used_bytes / q) * 100))
  })
  const available = createMemo(() =>
    Math.max(0, storage().quota_bytes - storage().used_bytes),
  )
  const colorScheme = createMemo<"danger" | "warning" | "info">(() => {
    const p = percent()
    if (p >= 100) return "danger"
    if (p >= 80) return "warning"
    return "info"
  })
  const barInfo = useColorModeValue("$info9", "$info7")
  const barWarn = useColorModeValue("$warn9", "$warn7")
  const barDanger = useColorModeValue("$danger9", "$danger7")
  const barBg = createMemo(() => {
    const p = percent()
    if (p >= 100) return barDanger()
    if (p >= 80) return barWarn()
    return barInfo()
  })
  const fmt = (n: number) => (n > 0 ? getFileSize(n) : "0B")
  const gridCols = createMemo(() =>
    unlimited() ? "repeat(2, 1fr)" : "repeat(3, 1fr)",
  )

  // ---- bandwidth (today) ----
  const bwUsed = createMemo(() => storage().bandwidth_used_bytes ?? 0)
  const bwLimit = createMemo(() => storage().bandwidth_limit_bytes ?? 0)
  const bwUnlimited = createMemo(() => bwLimit() <= 0)
  const bwPercent = createMemo(() => {
    const l = bwLimit()
    if (l <= 0) return 0
    return Math.min(100, Math.round((bwUsed() / l) * 100))
  })
  const bwColorScheme = createMemo<"danger" | "warning" | "info">(() => {
    const p = bwPercent()
    if (p >= 100) return "danger"
    if (p >= 80) return "warning"
    return "info"
  })
  const bwBarBg = createMemo(() => {
    const p = bwPercent()
    if (p >= 100) return barDanger()
    if (p >= 80) return barWarn()
    return barInfo()
  })

  const surface = useColorModeValue("$neutral1", "$neutral2")

  return (
    <VStack w="$full" alignItems="stretch" spacing="$5">
      <HStack justifyContent="space-between" flexWrap="wrap" gap="$2">
        <Heading size="lg">{t("manage.statistic.storage_usage")}</Heading>
        <Button
          size="sm"
          colorScheme="info"
          loading={loading()}
          onClick={refresh}
        >
          {t("manage.statistic.refresh")}
        </Button>
      </HStack>

      <Box
        p="$6"
        borderRadius="$lg"
        borderWidth="1px"
        borderColor="$neutral6"
        bg={surface()}
        w="$full"
      >
        <VStack spacing="$5" alignItems="stretch">
          <HStack justifyContent="space-between" flexWrap="wrap" gap="$2">
            <Heading size="sm">{t("manage.statistic.used_of_total")}</Heading>
            <Show
              when={unlimited()}
              fallback={
                <Badge colorScheme={colorScheme()}>
                  {t("manage.statistic.percent", { percent: percent() })}
                </Badge>
              }
            >
              <Badge colorScheme="success">
                {t("manage.statistic.unlimited")}
              </Badge>
            </Show>
          </HStack>

          <Show
            when={!unlimited()}
            fallback={
              <Text color="$neutral11">
                {t("manage.statistic.unlimited_desc", {
                  used: fmt(storage().used_bytes),
                })}
              </Text>
            }
          >
            <Box
              w="$full"
              h="$6"
              borderRadius="$md"
              bg={useColorModeValue("$neutral4", "$neutral7")()}
              overflow="hidden"
            >
              <Box
                h="$full"
                borderRadius="$md"
                bg={barBg()}
                w={`${percent()}%`}
                transition="width 0.3s ease"
              />
            </Box>
            <Text
              fontSize="$sm"
              color={percent() >= 100 ? "$danger10" : "$neutral11"}
            >
              {t("manage.statistic.used_of", {
                used: fmt(storage().used_bytes),
                total: fmt(storage().quota_bytes),
              })}
            </Text>
          </Show>
        </VStack>
      </Box>

      <Grid
        gap="$3"
        templateColumns={{
          "@initial": "1fr",
          "@sm": "repeat(2, 1fr)",
          "@md": gridCols(),
        }}
      >
        <Card
          label={t("manage.statistic.used")}
          value={fmt(storage().used_bytes)}
        />
        <Show
          when={!unlimited()}
          fallback={
            <Card
              label={t("manage.statistic.quota")}
              value={t("manage.statistic.unlimited")}
            />
          }
        >
          <Card
            label={t("manage.statistic.quota")}
            value={fmt(storage().quota_bytes)}
          />
          <Card
            label={t("manage.statistic.available")}
            value={fmt(available())}
          />
        </Show>
      </Grid>

      <HStack justifyContent="space-between" flexWrap="wrap" gap="$2">
        <Heading size="lg">{t("manage.statistic.bandwidth_usage")}</Heading>
      </HStack>

      <Box
        p="$6"
        borderRadius="$lg"
        borderWidth="1px"
        borderColor="$neutral6"
        bg={surface()}
        w="$full"
      >
        <VStack spacing="$5" alignItems="stretch">
          <HStack justifyContent="space-between" flexWrap="wrap" gap="$2">
            <Heading size="sm">{t("manage.statistic.bandwidth_today")}</Heading>
            <Show
              when={!bwUnlimited()}
              fallback={
                <Badge colorScheme="success">
                  {t("manage.statistic.unlimited")}
                </Badge>
              }
            >
              <Badge colorScheme={bwColorScheme()}>
                {t("manage.statistic.percent", { percent: bwPercent() })}
              </Badge>
            </Show>
          </HStack>

          <Show
            when={!bwUnlimited()}
            fallback={
              <Text color="$neutral11">
                {t("manage.statistic.unlimited_desc", { used: fmt(bwUsed()) })}
              </Text>
            }
          >
            <Box
              w="$full"
              h="$6"
              borderRadius="$md"
              bg={useColorModeValue("$neutral4", "$neutral7")()}
              overflow="hidden"
            >
              <Box
                h="$full"
                borderRadius="$md"
                bg={bwBarBg()}
                w={`${bwPercent()}%`}
                transition="width 0.3s ease"
              />
            </Box>
            <Text
              fontSize="$sm"
              color={bwPercent() >= 100 ? "$danger10" : "$neutral11"}
            >
              {t("manage.statistic.used_of", {
                used: fmt(bwUsed()),
                total: fmt(bwLimit()),
              })}
            </Text>
          </Show>
        </VStack>
      </Box>

      <Grid
        gap="$3"
        templateColumns={{
          "@initial": "1fr",
          "@sm": "repeat(2, 1fr)",
        }}
      >
        <Card
          label={t("manage.statistic.bandwidth_used")}
          value={fmt(bwUsed())}
          sub={t("manage.statistic.bandwindow")}
        />
        <Show
          when={!bwUnlimited()}
          fallback={
            <Card
              label={t("manage.statistic.bandwidth_limit")}
              value={t("manage.statistic.unlimited")}
            />
          }
        >
          <Card
            label={t("manage.statistic.bandwidth_limit")}
            value={fmt(bwLimit())}
          />
        </Show>
      </Grid>
    </VStack>
  )
}

export default Statistic

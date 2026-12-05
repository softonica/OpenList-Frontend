import {
  Badge,
  Box,
  Button,
  HStack,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tooltip,
  Tr,
  VStack,
} from "@hope-ui/solid"
import { createSignal, For } from "solid-js"
import { useFetch, useManageTitle, useRouter, useT } from "~/hooks"
import { handleResp, r } from "~/utils"
import { ManageRole, PResp, UserPermissions, UserRole } from "~/types"

const roleColorScheme = (id: number) => {
  switch (id) {
    case UserRole.GUEST:
      return "neutral"
    case UserRole.MINIMAX:
      return "info"
    case UserRole.PERTAMAX:
      return "warning"
    default:
      return "info"
  }
}

const Permissions = (props: { permission: number }) => {
  const t = useT()
  const color = (can: boolean) => `$${can ? "success" : "danger"}9`
  return (
    <HStack spacing="$0_5">
      <For each={UserPermissions}>
        {(item, i) => (
          <Tooltip label={t(`users.permissions.${item}`)}>
            <Box
              boxSize="$2"
              rounded="$full"
              bg={color(((props.permission >> i()) & 1) == 1)}
            ></Box>
          </Tooltip>
        )}
      </For>
    </HStack>
  )
}

const Roles = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.roles")
  const { to } = useRouter()
  const [getRolesLoading, getRoles] = useFetch((): PResp<ManageRole[]> =>
    r.get("/admin/role/list"),
  )
  const [roles, setRoles] = createSignal<ManageRole[]>([])
  const refresh = async () => {
    const resp = await getRoles()
    handleResp(resp, setRoles)
  }
  refresh()
  return (
    <VStack spacing="$2" alignItems="start" w="$full">
      <HStack spacing="$2">
        <Button
          colorScheme="accent"
          loading={getRolesLoading()}
          onClick={refresh}
        >
          {t("global.refresh")}
        </Button>
      </HStack>
      <Text fontSize="$sm" color="$neutral10">
        {t("roles.tips")}
      </Text>
      <Box w="$full" overflowX="auto">
        <Table highlightOnHover dense>
          <Thead>
            <Tr>
              <Th>{t("roles.role")}</Th>
              <Th>{t("users.permission")}</Th>
              <Th>{t("global.operations")}</Th>
            </Tr>
          </Thead>
          <Tbody>
            <For each={roles()}>
              {(role) => (
                <Tr>
                  <Td>
                    <Badge colorScheme={roleColorScheme(role.id) as any}>
                      {t(`users.roles.${role.name}`)}
                    </Badge>
                  </Td>
                  <Td>
                    <Permissions permission={role.permission} />
                  </Td>
                  <Td>
                    <Button
                      onClick={() => {
                        to(`/@manage/roles/edit/${role.id}`)
                      }}
                    >
                      {t("global.edit")}
                    </Button>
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

export default Roles

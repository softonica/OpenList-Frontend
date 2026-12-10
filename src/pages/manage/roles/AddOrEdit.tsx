import {
  Badge,
  Button,
  Checkbox,
  Flex,
  FormControl,
  FormHelperText,
  FormLabel,
  Heading,
  Input,
  VStack,
} from "@hope-ui/solid"
import { MaybeLoading, FolderChooseInput } from "~/components"
import { useFetch, useRouter, useT } from "~/hooks"
import { handleResp, notify, r } from "~/utils"
import { ManageRole, PEmptyResp, PResp, UserPermissions } from "~/types"
import { createStore } from "solid-js/store"
import { For, Show } from "solid-js"

const Permission = (props: {
  can: boolean
  onChange: (val: boolean) => void
  name: string
}) => {
  const t = useT()
  return (
    <FormControl
      display="inline-flex"
      flexDirection="row"
      alignItems="center"
      gap="$2"
      rounded="$md"
      shadow="$md"
      p="$2"
      w="fit-content"
    >
      <FormLabel mb="0">{t(`users.permissions.${props.name}`)}</FormLabel>
      <Checkbox
        checked={props.can}
        onChange={() => props.onChange(!props.can)}
      />
    </FormControl>
  )
}

const AddOrEdit = () => {
  const t = useT()
  const { params, back } = useRouter()
  const { id } = params
  const [role, setRole] = createStore<ManageRole>({
    id: 0,
    name: "",
    permission: 0,
  })
  const [roleLoading, loadRole] = useFetch((): PResp<ManageRole> =>
    r.get(`/admin/role/get?id=${id}`),
  )

  const initEdit = async () => {
    const resp = await loadRole()
    handleResp<ManageRole>(resp, setRole)
  }
  if (id) {
    initEdit()
  }
  const [okLoading, ok] = useFetch((): PEmptyResp => {
    return r.post("/admin/role/update", role)
  })
  return (
    <MaybeLoading loading={roleLoading()}>
      <VStack w="$full" alignItems="start" spacing="$2">
        <Heading>{t(`global.edit`)}</Heading>
        <FormControl w="$full" display="flex" flexDirection="column">
          <FormLabel display="flex" alignItems="center">
            {t(`roles.role`)}
          </FormLabel>
          <Badge colorScheme="info" fontSize="$md">
            {t(`users.roles.${role.name}`)}
          </Badge>
        </FormControl>
        <FormControl w="$full" required>
          <FormLabel display="flex" alignItems="center">
            {t(`users.permission`)}
          </FormLabel>
          <Flex w="$full" wrap="wrap" gap="$2">
            <For each={UserPermissions}>
              {(item, i) => (
                <Permission
                  name={item}
                  can={((role.permission >> i()) & 1) == 1}
                  onChange={(val) => {
                    if (val) {
                      setRole("permission", (role.permission |= 1 << i()))
                    } else {
                      setRole("permission", (role.permission &= ~(1 << i())))
                    }
                  }}
                />
              )}
            </For>
          </Flex>
          <FormHelperText>{t(`roles.permission-tips`)}</FormHelperText>
        </FormControl>
        <Show
          when={role.storage_quota !== null && role.storage_quota !== undefined}
        >
          <FormControl w="$full" display="flex" flexDirection="column">
            <FormLabel for="storage_quota" display="flex" alignItems="center">
              {t(`roles.storage_quota`)}
            </FormLabel>
            <Input
              id="storage_quota"
              type="number"
              value={role.storage_quota ?? 0}
              onInput={(e) =>
                setRole("storage_quota", parseInt(e.currentTarget.value || "0"))
              }
            />
            <FormHelperText>{t(`roles.storage_quota-tips`)}</FormHelperText>
          </FormControl>
        </Show>
        <Show
          when={
            role.bandwidth_daily !== null && role.bandwidth_daily !== undefined
          }
        >
          <FormControl w="$full" display="flex" flexDirection="column">
            <FormLabel for="bandwidth_daily" display="flex" alignItems="center">
              {t(`roles.bandwidth_daily`)}
            </FormLabel>
            <Input
              id="bandwidth_daily"
              type="number"
              value={role.bandwidth_daily ?? 0}
              onInput={(e) =>
                setRole(
                  "bandwidth_daily",
                  parseInt(e.currentTarget.value || "0"),
                )
              }
            />
            <FormHelperText>{t(`roles.bandwidth_daily-tips`)}</FormHelperText>
          </FormControl>
        </Show>
        <Show when={role.base_dir !== null && role.base_dir !== undefined}>
          <FormControl w="$full" display="flex" flexDirection="column">
            <FormLabel for="base_dir" display="flex" alignItems="center">
              {t(`roles.base_dir`)}
            </FormLabel>
            <FolderChooseInput
              id="base_dir"
              value={role.base_dir ?? ""}
              onChange={(path) => setRole("base_dir", path)}
              onlyFolder
            />
            <FormHelperText>{t(`roles.base_dir-tips`)}</FormHelperText>
          </FormControl>
        </Show>
        <Button
          loading={okLoading()}
          onClick={async () => {
            const resp = await ok()
            handleResp(resp, () => {
              notify.success(t("global.save_success"))
              back()
            })
          }}
        >
          {t(`global.save`)}
        </Button>
      </VStack>
    </MaybeLoading>
  )
}

export default AddOrEdit

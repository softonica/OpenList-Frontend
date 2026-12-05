import {
  Button,
  Checkbox,
  Flex,
  FormControl,
  FormHelperText,
  FormLabel,
  Heading,
  Input,
  Select,
  Text,
  VStack,
} from "@hope-ui/solid"
import { MaybeLoading, FolderChooseInput, SelectOptions } from "~/components"
import { useFetch, useRouter, useT } from "~/hooks"
import { handleResp, notify, r } from "~/utils"
import {
  PEmptyResp,
  PResp,
  User,
  UserMethods,
  UserPermissions,
  UserRole,
} from "~/types"
import { createStore } from "solid-js/store"
import { For, Show } from "solid-js"
import { Me, me, setMe } from "~/store"
import { PublicKeys } from "./PublicKeys"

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
  const { params, to } = useRouter()
  const { id } = params
  const [user, setUser] = createStore<User>({
    id: 0,
    username: "",
    password: "",
    base_path: "",
    role: 0,
    permission: 0,
    disabled: false,
    sso_id: "",
    allow_ldap: false,
    storage_quota: -1,
  })
  const [userLoading, loadUser] = useFetch((): PResp<User> =>
    r.get(`/admin/user/get?id=${id}`),
  )

  const initEdit = async () => {
    const resp = await loadUser()
    handleResp<User>(resp, setUser)
  }
  if (id) {
    initEdit()
  }
  const [okLoading, ok] = useFetch((): PEmptyResp => {
    return r.post(`/admin/user/${id ? "update" : "create"}`, user)
  })
  return (
    <MaybeLoading loading={userLoading()}>
      <VStack w="$full" alignItems="start" spacing="$2">
        <Heading>{t(`global.${id ? "edit" : "add"}`)}</Heading>
        <Show when={!UserMethods.is_guest(user)}>
          <FormControl w="$full" display="flex" flexDirection="column" required>
            <FormLabel for="username" display="flex" alignItems="center">
              {t(`users.username`)}
            </FormLabel>
            <Input
              id="username"
              value={user.username}
              onInput={(e) => setUser("username", e.currentTarget.value)}
            />
          </FormControl>
          <FormControl w="$full" display="flex" flexDirection="column" required>
            <FormLabel for="password" display="flex" alignItems="center">
              {t(`users.password`)}
            </FormLabel>
            <Input
              id="password"
              type="password"
              placeholder="********"
              value={user.password}
              onInput={(e) => setUser("password", e.currentTarget.value)}
            />
          </FormControl>
        </Show>

        <FormControl w="$full" display="flex" flexDirection="column" required>
          <FormLabel for="base_path" display="flex" alignItems="center">
            {t(`users.base_path`)}
          </FormLabel>
          <FolderChooseInput
            id="base_path"
            value={user.base_path}
            onChange={(path) => setUser("base_path", path)}
            onlyFolder
          />
        </FormControl>
        <FormControl w="$full" display="flex" flexDirection="column" required>
          <FormLabel for="role" display="flex" alignItems="center">
            {t(`users.role`)}
          </FormLabel>
          <Select
            id="role"
            value={String(user.role)}
            onChange={(e) => setUser("role", parseInt(e))}
            disabled={
              !!id && (user.username === "guest" || user.username === "admin")
            }
          >
            <SelectOptions
              options={[
                {
                  key: String(UserRole.ADMIN),
                  label: t("users.roles.admin"),
                },
                {
                  key: String(UserRole.PERTAMAX),
                  label: t("users.roles.pertamax"),
                },
                {
                  key: String(UserRole.MINIMAX),
                  label: t("users.roles.minimax"),
                },
                {
                  key: String(UserRole.GENERAL),
                  label: t("users.roles.general"),
                },
              ]}
            />
          </Select>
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
                  can={UserMethods.can(user, i())}
                  onChange={(val) => {
                    if (val) {
                      setUser("permission", (user.permission |= 1 << i()))
                    } else {
                      setUser("permission", (user.permission &= ~(1 << i())))
                    }
                  }}
                />
              )}
            </For>
          </Flex>
        </FormControl>
        <FormControl w="fit-content" display="flex">
          <Checkbox
            css={{ whiteSpace: "nowrap" }}
            id="disabled"
            onChange={(e: any) => setUser("disabled", e.currentTarget.checked)}
            color="$neutral10"
            fontSize="$sm"
            checked={user.disabled}
          >
            {t(`users.disabled`)}
          </Checkbox>
        </FormControl>
        <FormControl w="fit-content" display="flex">
          <Checkbox
            css={{ whiteSpace: "nowrap" }}
            id="allow_ldap"
            onChange={(e: any) =>
              setUser("allow_ldap", e.currentTarget.checked)
            }
            color="$neutral10"
            fontSize="$sm"
            checked={user.allow_ldap}
          >
            {t(`users.allow_ldap`)}
          </Checkbox>
        </FormControl>
        <Show when={!UserMethods.is_guest(user) && !UserMethods.is_admin(user)}>
          <FormControl w="$full" display="flex" flexDirection="column">
            <FormLabel for="storage_quota" display="flex" alignItems="center">
              {t(`users.storage_quota`)}
            </FormLabel>
            <Input
              id="storage_quota"
              type="number"
              value={user.storage_quota ?? -1}
              onInput={(e) =>
                setUser(
                  "storage_quota",
                  parseInt(e.currentTarget.value || "-1"),
                )
              }
            />
            <FormHelperText>{t(`users.storage_quota-tips`)}</FormHelperText>
          </FormControl>
          <Show when={id}>
            <FormControl w="$full">
              <FormLabel display="flex" alignItems="center">
                {t(`users.storage_used`)}
              </FormLabel>
              <Text fontSize="$sm" color="$neutral11">
                {(user.storage_used ?? 0).toLocaleString()} bytes
              </Text>
            </FormControl>
          </Show>
        </Show>
        <Button
          loading={okLoading()}
          onClick={async () => {
            const resp = await ok()
            // TODO maybe can use handleRespWithNotifySuccess
            handleResp(resp, async () => {
              notify.success(t("global.save_success"))
              if (user.username === me().username)
                handleResp(await (r.get("/me") as PResp<Me>), setMe)
              to("/@manage/users", false, { replace: true })
            })
          }}
        >
          {t(`global.${id ? "save" : "add"}`)}
        </Button>
        <Show when={id && !UserMethods.is_guest(user)}>
          <PublicKeys isMine={false} userId={parseInt(id)} />
        </Show>
      </VStack>
    </MaybeLoading>
  )
}

export default AddOrEdit

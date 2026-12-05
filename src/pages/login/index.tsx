import {
  Image,
  Center,
  Flex,
  Heading,
  Text,
  Input,
  Button,
  useColorModeValue,
  HStack,
  VStack,
  Checkbox,
  Icon,
  Box,
  InputGroup,
  InputLeftElement,
  Divider,
} from "@hope-ui/solid"
import { createMemo, createSignal, Show, onMount, onCleanup } from "solid-js"
import { SwitchColorMode, SwitchLanguageWhite } from "~/components"
import { useFetch, useLoading, useT, useTitle, useRouter } from "~/hooks"
import {
  changeToken,
  r,
  notify,
  handleRespWithoutAuthAndNotify,
  base_path,
  handleResp,
  hashPwd,
} from "~/utils"
import { PResp, Resp } from "~/types"
import LoginBg from "./LoginBg"
import { createStorageSignal } from "@solid-primitives/storage"
import { getSetting, getSettingBool } from "~/store"
import { SSOLogin } from "./SSOLogin"
import {
  IoFingerPrint,
  IoPersonOutline,
  IoLockClosedOutline,
  IoKeypadOutline,
} from "solid-icons/io"
const supported = () =>
  !!globalThis.PublicKeyCredential?.parseRequestOptionsFromJSON

const Login = () => {
  const logos = getSetting("logo").split("\n")
  const logo = useColorModeValue(logos[0], logos.pop())
  const t = useT()
  const title = createMemo(() => {
    return `${t("login.login_to")} ${getSetting("site_title")}`
  })
  useTitle(title)
  const cardBg = useColorModeValue(
    "rgba(255,255,255,0.85)",
    "rgba(26,32,44,0.85)",
  )
  const inputBg = useColorModeValue("$white", "$neutral2")
  const dividerColor = useColorModeValue("$blackAlpha5", "$whiteAlpha5")
  const iconColor = useColorModeValue("$neutral9", "$neutral7")
  const [username, setUsername] = createSignal(
    localStorage.getItem("username") || "",
  )
  const [password, setPassword] = createSignal(
    localStorage.getItem("password") || "",
  )
  const [opt, setOpt] = createSignal("")
  const [useauthn, setuseauthn] = createSignal(false)
  const [remember, setRemember] = createStorageSignal("remember-pwd", "false")
  const [useLdap, setUseLdap] = createSignal(false)
  const [isRegister, setIsRegister] = createSignal(false)
  const [confirm, setConfirm] = createSignal("")
  const [loading, data] = useLoading(
    async (): Promise<Resp<{ token: string }>> => {
      if (useLdap()) {
        return r.post("/auth/login/ldap", {
          username: username(),
          password: password(),
          otp_code: opt(),
        })
      } else {
        return r.post("/auth/login/hash", {
          username: username(),
          password: hashPwd(password()),
          otp_code: opt(),
        })
      }
    },
  )
  const [, postauthnlogin] = useFetch(
    (
      session: string,
      credentials: PublicKeyCredential,
      username: string,
      signal: AbortSignal | undefined,
    ): Promise<Resp<{ token: string }>> =>
      r.post(
        "/authn/webauthn_finish_login?username=" + username,
        JSON.stringify(credentials.toJSON()),
        {
          headers: {
            session: session,
          },
          signal,
        },
      ),
  )
  interface WebAuthnTemp {
    session: string
    options: { publicKey: PublicKeyCredentialRequestOptionsJSON }
  }
  const [, getauthntemp] = useFetch(
    (username, signal: AbortSignal | undefined): PResp<WebAuthnTemp> =>
      r.get("/authn/webauthn_begin_login?username=" + username, {
        signal,
      }),
  )
  const { searchParams, to } = useRouter()
  const isAuthnConditionalAvailable = async (): Promise<boolean> => {
    if (
      PublicKeyCredential &&
      "isConditionalMediationAvailable" in PublicKeyCredential
    ) {
      return await PublicKeyCredential.isConditionalMediationAvailable()
    } else {
      return false
    }
  }
  const AuthnSignEnabled = getSettingBool("webauthn_login_enabled")
  const AuthnSwitch = async () => {
    setuseauthn(!useauthn())
  }
  let AuthnSignal: AbortController | null = null
  const AuthnLogin = async (conditional?: boolean) => {
    if (!supported()) {
      if (!conditional) {
        notify.error(t("users.webauthn_not_supported"))
      }
      return
    }
    if (conditional && !(await isAuthnConditionalAvailable())) {
      return
    }
    AuthnSignal?.abort()
    const controller = new AbortController()
    AuthnSignal = controller
    const username_login: string = conditional ? "" : username()
    if (!conditional && remember() === "true") {
      localStorage.setItem("username", username())
    } else {
      localStorage.removeItem("username")
    }
    const resp = await getauthntemp(username_login, controller.signal)
    handleResp(resp, async (data) => {
      try {
        const requestOptions: CredentialRequestOptions = {
          publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(
            data.options.publicKey,
          ),
          signal: controller.signal,
        }
        if (conditional) {
          requestOptions.mediation = "conditional"
        }
        const credentials = (await navigator.credentials.get(
          requestOptions,
        )) as PublicKeyCredential
        const resp = await postauthnlogin(
          data.session,
          credentials,
          username_login,
          controller.signal,
        )
        handleRespWithoutAuthAndNotify(
          resp,
          (data) => {
            notify.success(t("login.success"))
            changeToken(data.token)
            to(
              decodeURIComponent(searchParams.redirect || base_path || "/"),
              true,
            )
          },
          (msg) => {
            notify.error(msg)
          },
        )
      } catch (error: unknown) {
        if (error instanceof Error && error.name != "AbortError")
          notify.error(error.message)
      }
    })
  }
  const AuthnCleanUpHandler = () => AuthnSignal?.abort()
  onMount(() => {
    if (AuthnSignEnabled) {
      window.addEventListener("beforeunload", AuthnCleanUpHandler)
      AuthnLogin(true)
    }
  })
  onCleanup(() => {
    AuthnSignal?.abort()
    window.removeEventListener("beforeunload", AuthnCleanUpHandler)
  })

  const Login = async () => {
    if (loading()) return

    if (!useauthn()) {
      if (remember() === "true") {
        localStorage.setItem("username", username())
        localStorage.setItem("password", password())
      } else {
        localStorage.removeItem("username")
        localStorage.removeItem("password")
      }
      const resp = await data()
      handleRespWithoutAuthAndNotify(
        resp,
        (data) => {
          notify.success(t("login.success"))
          changeToken(data.token)
          to(
            decodeURIComponent(searchParams.redirect || base_path || "/"),
            true,
          )
        },
        (msg, code) => {
          if (!needOpt() && code === 402) {
            setNeedOpt(true)
          } else {
            notify.error(msg)
          }
        },
      )
    } else {
      await AuthnLogin()
    }
  }
  const [needOpt, setNeedOpt] = createSignal(false)
  const [regLoading, doRegister] = useFetch(
    (): Promise<Resp<{ token: string }>> =>
      r.post("/auth/register", {
        username: username().trim(),
        password: password(),
      }),
  )
  const Register = async () => {
    if (!username().trim()) {
      notify.error(t("login.username-tips"))
      return
    }
    if (password().length < 6) {
      notify.error(t("login.password_min"))
      return
    }
    if (password() !== confirm()) {
      notify.error(t("users.confirm_password_not_same"))
      return
    }
    const resp = await doRegister()
    handleRespWithoutAuthAndNotify(
      resp,
      (data) => {
        notify.success(t("login.register_success"))
        changeToken(data.token)
        localStorage.removeItem("password")
        to(decodeURIComponent(searchParams.redirect || base_path || "/"), true)
      },
      (msg) => notify.error(msg),
    )
  }
  const ldapLoginEnabled = getSettingBool("ldap_login_enabled")
  const ldapLoginTips = getSetting("ldap_login_tips")
  if (ldapLoginEnabled) {
    setUseLdap(true)
  }

  return (
    <Center zIndex="$docked" w="$full" h="100vh" position="relative">
      <Box
        w={{
          "@initial": "92%",
          "@sm": "400px",
        }}
        maxW="400px"
        p={{ "@initial": "$6", "@sm": "$8" }}
        rounded="28px"
        bgColor={cardBg()}
        style={{
          "backdrop-filter": "blur(20px)",
          "-webkit-backdrop-filter": "blur(20px)",
          "box-shadow": "0 8px 32px rgba(0,0,0,0.12)",
          border: "1px solid rgba(255,255,255,0.2)",
        }}
      >
        <VStack spacing="$5" w="$full">
          <Flex
            direction="column"
            alignItems="center"
            justifyContent="center"
            gap="$3"
            w="$full"
            py="$2"
          >
            <Image
              boxSize="$16"
              src={logo()}
              fallbackSrc="/static/manifest.json"
              mx="auto"
              style={{ "border-radius": "16px" }}
            />
            <Heading
              fontSize="$xl"
              fontWeight="$semibold"
              color="$neutral12"
              textAlign="center"
              w="$full"
            >
              {title()}
            </Heading>
          </Flex>

          <Show
            when={!needOpt()}
            fallback={
              <InputGroup w="$full">
                <InputLeftElement>
                  <Icon as={IoKeypadOutline} color="$neutral8" />
                </InputLeftElement>
                <Input
                  id="totp"
                  name="otp"
                  placeholder={t("login.otp-tips")}
                  value={opt()}
                  onInput={(e) => {
                    const code = e.currentTarget.value
                    setOpt(code)
                    if (/^\d{6}$/.test(code)) {
                      void Login()
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") Login()
                  }}
                  bgColor={inputBg()}
                  rounded="$lg"
                  pl="$10"
                  size="lg"
                />
              </InputGroup>
            }
          >
            <InputGroup w="$full">
              <InputLeftElement>
                <Icon as={IoPersonOutline} color="$neutral8" />
              </InputLeftElement>
              <Input
                name="username"
                placeholder={t("login.username-tips")}
                value={username()}
                onInput={(e) => setUsername(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") Login()
                }}
                bgColor={inputBg()}
                rounded="$lg"
                pl="$10"
                size="lg"
              />
            </InputGroup>

            <Show when={!useauthn()}>
              <InputGroup w="$full">
                <InputLeftElement>
                  <Icon as={IoLockClosedOutline} color="$neutral8" />
                </InputLeftElement>
                <Input
                  name="password"
                  placeholder={t("login.password-tips")}
                  type="password"
                  value={password()}
                  onInput={(e) => setPassword(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") isRegister() ? Register() : Login()
                  }}
                  bgColor={inputBg()}
                  rounded="$lg"
                  pl="$10"
                  size="lg"
                />
              </InputGroup>
            </Show>

            <Show when={isRegister()}>
              <InputGroup w="$full">
                <InputLeftElement>
                  <Icon as={IoLockClosedOutline} color="$neutral8" />
                </InputLeftElement>
                <Input
                  name="confirm_password"
                  placeholder={t("login.confirm_password")}
                  type="password"
                  value={confirm()}
                  onInput={(e) => setConfirm(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") Register()
                  }}
                  bgColor={inputBg()}
                  rounded="$lg"
                  pl="$10"
                  size="lg"
                />
              </InputGroup>
            </Show>

            <Show when={!isRegister()}>
              <Flex
                w="$full"
                fontSize="$xs"
                color="$neutral10"
                justifyContent="space-between"
                alignItems="center"
                px="$1"
              >
                <Checkbox
                  size="sm"
                  checked={remember() === "true"}
                  onChange={() =>
                    setRemember(remember() === "true" ? "false" : "true")
                  }
                >
                  {t("login.remember")}
                </Checkbox>
                <Text
                  as="a"
                  target="_blank"
                  href={t("login.forget_url")}
                  cursor="pointer"
                  _hover={{ color: "$info9" }}
                >
                  {t("login.forget")}
                </Text>
              </Flex>
            </Show>
          </Show>

          <Button
            w="$full"
            size="lg"
            rounded="$lg"
            loading={isRegister() ? regLoading() : loading()}
            onClick={() => (isRegister() ? Register() : Login())}
            colorScheme="info"
            fontWeight="$semibold"
          >
            {isRegister() ? t("login.register") : t("login.login")}
          </Button>

          <Show when={getSettingBool("register_enabled")}>
            <Text
              fontSize="$sm"
              cursor="pointer"
              color="$info9"
              onClick={() => setIsRegister(!isRegister())}
              _hover={{ textDecoration: "underline" }}
            >
              {isRegister()
                ? t("login.back_to_login")
                : t("login.no_account_register")}
            </Text>
          </Show>

          <Show when={ldapLoginEnabled && !isRegister()}>
            <Checkbox
              size="sm"
              w="$full"
              checked={useLdap() === true}
              onChange={() => setUseLdap(!useLdap())}
            >
              {ldapLoginTips}
            </Checkbox>
          </Show>

          <Show when={getSettingBool("allow_mounted")}>
            <Button
              w="$full"
              variant="ghost"
              colorScheme="neutral"
              fontSize="$sm"
              fontWeight="$normal"
              onClick={() => {
                changeToken()
                to(
                  decodeURIComponent(searchParams.redirect || base_path || "/"),
                  true,
                )
              }}
            >
              {t("login.use_guest")} →
            </Button>
          </Show>
        </VStack>

        <Divider my="$5" borderColor={dividerColor()} />

        <Flex
          justifyContent="center"
          alignItems="center"
          gap="$3"
          color={iconColor()}
        >
          <SwitchLanguageWhite />
          <SwitchColorMode />
          <SSOLogin />
          <Show when={AuthnSignEnabled}>
            <Icon
              cursor="pointer"
              boxSize="$7"
              as={IoFingerPrint}
              onclick={AuthnSwitch}
              _hover={{ color: "$info9" }}
            />
          </Show>
        </Flex>
      </Box>
      <LoginBg />
    </Center>
  )
}

export default Login

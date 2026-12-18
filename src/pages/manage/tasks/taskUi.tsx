import { Box, HStack, Text, VStack, useColorMode } from "@hope-ui/solid"
import { createMemo, Show } from "solid-js"
import type { JSX } from "solid-js"
import type { EncodeStatus } from "~/types/encode"

export type BadgeTone =
  "neutral" | "sky" | "blue" | "emerald" | "rose" | "amber" | "indigo"

export const lightPalette = {
  card: "#ffffff",
  cardBorder: "rgba(203,213,225,0.9)",
  panel: "#f8fafc",
  input: "#ffffff",
  headerRow: "#f1f5f9",
  rowHover: "rgba(241,245,249,0.8)",
  actionBar: "#f8fafc",
  text: "#0f172a",
  textSoft: "#334155",
  muted: "#64748b",
  subtle: "#94a3b8",
  border: "rgba(203,213,225,0.9)",
  borderSoft: "rgba(226,232,240,0.9)",
  neutralText: "#334155",
  neutralBg: "rgba(241,245,249,0.9)",
  neutralBorder: "rgba(203,213,225,0.9)",
  neutralDot: "#64748b",
  skyText: "#0369a1",
  skyBg: "rgba(14,165,233,0.1)",
  skyBorder: "rgba(14,165,233,0.3)",
  skyDot: "#0284c7",
  blueText: "#1d4ed8",
  blueBg: "rgba(59,130,246,0.1)",
  blueBorder: "rgba(59,130,246,0.3)",
  blueDot: "#3b82f6",
  emeraldText: "#047857",
  emeraldBg: "rgba(16,185,129,0.1)",
  emeraldBorder: "rgba(16,185,129,0.3)",
  emeraldDot: "#10b981",
  roseText: "#be123c",
  roseBg: "rgba(244,63,94,0.08)",
  roseBorder: "rgba(244,63,94,0.3)",
  roseDot: "#e11d48",
  roseDeep: "rgba(244,63,94,0.06)",
  roseBorderSoft: "rgba(244,63,94,0.22)",
  amberText: "#92400e",
  amberBg: "rgba(245,158,11,0.1)",
  amberBorder: "rgba(245,158,11,0.3)",
  amberDot: "#d97706",
  indigoText: "#4338ca",
  indigoBg: "rgba(99,102,241,0.1)",
  indigoBorder: "rgba(99,102,241,0.3)",
  indigo: "#4f46e5",
  btnSecondaryBg: "rgba(241,245,249,0.9)",
  shadow:
    "0 10px 15px -3px rgb(15 23 42 / 0.08), 0 4px 6px -4px rgb(15 23 42 / 0.08)",
}

export const darkPalette = {
  card: "#141923",
  cardBorder: "rgba(30,41,59,0.9)",
  panel: "#0e121b",
  input: "#0d111a",
  headerRow: "#111622",
  rowHover: "rgba(30,41,59,0.35)",
  actionBar: "#0f131d",
  text: "#f1f5f9",
  textSoft: "#e2e8f0",
  muted: "#94a3b8",
  subtle: "#64748b",
  border: "rgba(51,65,85,0.8)",
  borderSoft: "rgba(30,41,59,0.8)",
  neutralText: "#e2e8f0",
  neutralBg: "rgba(51,65,85,0.7)",
  neutralBorder: "rgba(71,85,105,0.6)",
  neutralDot: "#94a3b8",
  skyText: "#7dd3fc",
  skyBg: "rgba(14,165,233,0.15)",
  skyBorder: "rgba(14,165,233,0.35)",
  skyDot: "#38bdf8",
  blueText: "#93c5fd",
  blueBg: "rgba(59,130,246,0.2)",
  blueBorder: "rgba(59,130,246,0.4)",
  blueDot: "#60a5fa",
  emeraldText: "#6ee7b7",
  emeraldBg: "rgba(16,185,129,0.15)",
  emeraldBorder: "rgba(16,185,129,0.35)",
  emeraldDot: "#34d399",
  roseText: "#fda4af",
  roseBg: "rgba(244,63,94,0.1)",
  roseBorder: "rgba(244,63,94,0.35)",
  roseDot: "#fb7185",
  roseDeep: "rgba(76,5,25,0.4)",
  roseBorderSoft: "rgba(244,63,94,0.25)",
  amberText: "#fcd34d",
  amberBg: "rgba(245,158,11,0.1)",
  amberBorder: "rgba(245,158,11,0.25)",
  amberDot: "#fbbf24",
  indigoText: "#c7d2fe",
  indigoBg: "rgba(99,102,241,0.2)",
  indigoBorder: "rgba(99,102,241,0.35)",
  indigo: "#6366f1",
  btnSecondaryBg: "rgba(30,41,59,0.8)",
  shadow: "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
}

export type Palette = typeof darkPalette

export const toneStyles = (tone: BadgeTone, c: Palette) => {
  switch (tone) {
    case "sky":
      return {
        text: c.skyText,
        bg: c.skyBg,
        border: c.skyBorder,
        dot: c.skyDot,
      }
    case "blue":
      return {
        text: c.blueText,
        bg: c.blueBg,
        border: c.blueBorder,
        dot: c.blueDot,
      }
    case "emerald":
      return {
        text: c.emeraldText,
        bg: c.emeraldBg,
        border: c.emeraldBorder,
        dot: c.emeraldDot,
      }
    case "rose":
      return {
        text: c.roseText,
        bg: c.roseBg,
        border: c.roseBorder,
        dot: c.roseDot,
      }
    case "amber":
      return {
        text: c.amberText,
        bg: c.amberBg,
        border: c.amberBorder,
        dot: c.amberDot,
      }
    case "indigo":
      return {
        text: c.indigoText,
        bg: c.indigoBg,
        border: c.indigoBorder,
        dot: c.indigo,
      }
    default:
      return {
        text: c.neutralText,
        bg: c.neutralBg,
        border: c.neutralBorder,
        dot: c.neutralDot,
      }
  }
}

export const statusBorderColor = (tone: BadgeTone, c: Palette) =>
  toneStyles(tone, c).dot

export const encodeStatusTone = (status: EncodeStatus): BadgeTone => {
  switch (status) {
    case "downloading":
    case "uploading":
      return "sky"
    case "encoding":
      return "indigo"
    case "pending":
    case "paused":
      return "amber"
    case "done":
      return "emerald"
    case "failed":
      return "rose"
    case "cancelled":
    default:
      return "neutral"
  }
}

export const taskCssVars = (c: Palette) => ({
  "--eb-card": c.card,
  "--eb-card-border": c.cardBorder,
  "--eb-panel": c.panel,
  "--eb-input": c.input,
  "--eb-header-row": c.headerRow,
  "--eb-row-hover": c.rowHover,
  "--eb-action-bar": c.actionBar,
  "--eb-border": c.border,
  "--eb-border-soft": c.borderSoft,
  "--eb-text": c.text,
  "--eb-text-soft": c.textSoft,
  "--eb-muted": c.muted,
  "--eb-subtle": c.subtle,
  "--eb-indigo": c.indigo,
  "--eb-indigo-bg": c.indigoBg,
  "--eb-indigo-border": c.indigoBorder,
  "--eb-indigo-text": c.indigoText,
  "--eb-sky-text": c.skyText,
  "--eb-sky-bg": c.skyBg,
  "--eb-sky-border": c.skyBorder,
  "--eb-sky-dot": c.skyDot,
  "--eb-blue-text": c.blueText,
  "--eb-blue-bg": c.blueBg,
  "--eb-blue-border": c.blueBorder,
  "--eb-blue-dot": c.blueDot,
  "--eb-emerald-text": c.emeraldText,
  "--eb-emerald-bg": c.emeraldBg,
  "--eb-emerald-border": c.emeraldBorder,
  "--eb-emerald-dot": c.emeraldDot,
  "--eb-rose-text": c.roseText,
  "--eb-rose-bg": c.roseBg,
  "--eb-rose-border": c.roseBorder,
  "--eb-rose-border-soft": c.roseBorderSoft,
  "--eb-rose-deep": c.roseDeep,
  "--eb-amber-text": c.amberText,
  "--eb-amber-bg": c.amberBg,
  "--eb-amber-border": c.amberBorder,
})

export const taskPageCss = {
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
  "& .hope-form-label": {
    marginBottom: "4px",
    fontSize: "11px",
    fontWeight: 500,
    color: "var(--eb-muted)",
  },
  "& .hope-checkbox__label": {
    fontSize: "12px",
    fontWeight: 500,
    color: "var(--eb-text-soft)",
  },
  "& .hope-switch__label": {
    fontSize: "14px",
    fontWeight: 600,
    color: "var(--eb-text)",
  },
}

export const useTaskPalette = () => {
  const { colorMode } = useColorMode()
  return createMemo<Palette>(() =>
    colorMode() === "light" ? lightPalette : darkPalette,
  )
}

export const TaskPage = (props: { children: JSX.Element; maxW?: string }) => {
  const p = useTaskPalette()
  return (
    <Box
      w="$full"
      maxW={props.maxW ?? "1152px"}
      mx="auto"
      style={taskCssVars(p()) as any}
      css={taskPageCss}
    >
      <VStack w="$full" alignItems="stretch" spacing="14px">
        {props.children}
      </VStack>
    </Box>
  )
}

export const TaskCard = (props: { children: JSX.Element }) => {
  const p = useTaskPalette()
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
      {props.children}
    </VStack>
  )
}

export const TaskToolbar = (props: { children: JSX.Element }) => {
  const p = useTaskPalette()
  return (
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
      {props.children}
    </Box>
  )
}

export const TaskButtonRow = (props: { children: JSX.Element }) => (
  <Box
    w={{ "@initial": "$full", "@sm": "auto" }}
    maxW="$full"
    minW="0"
    display="flex"
    flexWrap={{ "@initial": "nowrap", "@sm": "wrap" }}
    overflowX={{ "@initial": "auto", "@sm": "visible" }}
    overflowY="hidden"
    alignItems="center"
    gap="6px"
    css={{
      WebkitOverflowScrolling: "touch",
      "& > *": { flexShrink: 0 },
      "&::-webkit-scrollbar": { height: "4px" },
      "&::-webkit-scrollbar-thumb": {
        background: "var(--eb-border)",
        borderRadius: "999px",
      },
      "&::-webkit-scrollbar-track": { background: "transparent" },
    }}
  >
    {props.children}
  </Box>
)

export const TaskSectionTitle = (props: {
  icon?: JSX.Element
  label: string
  meta?: string
  title?: string
}) => {
  const p = useTaskPalette()
  return (
    <HStack
      w="$full"
      alignItems="center"
      justifyContent="space-between"
      gap="8px"
      flexWrap="wrap"
    >
      <HStack spacing="8px" alignItems="center" flexWrap="wrap" minW="0">
        {props.icon}
        <Text
          as="h2"
          fontSize="12px"
          fontWeight="600"
          letterSpacing="0.05em"
          textTransform="uppercase"
          color={p().textSoft}
        >
          {props.label}
        </Text>
        <Show when={props.meta}>
          <Text fontSize="11px" color={p().muted} title={props.title}>
            {props.meta}
          </Text>
        </Show>
      </HStack>
    </HStack>
  )
}

export const TaskPill = (props: {
  label: string
  tone: BadgeTone
  palette: Palette
  dot?: boolean
}) => {
  const c = () => toneStyles(props.tone, props.palette)
  return (
    <Box
      as="span"
      display="inline-flex"
      alignItems="center"
      gap="6px"
      px="6px"
      py="2px"
      rounded="4px"
      borderWidth="1px"
      borderColor={c().border}
      bgColor={c().bg}
      color={c().text}
      fontSize="10px"
      fontWeight="700"
      letterSpacing="0.025em"
      textTransform="uppercase"
      lineHeight="1.4"
      css={{ whiteSpace: "nowrap" }}
      flexShrink={0}
    >
      <Show when={props.dot}>
        <Box
          as="span"
          w="6px"
          h="6px"
          rounded="$full"
          bgColor={c().dot}
          flexShrink={0}
        />
      </Show>
      {props.label}
    </Box>
  )
}

import * as i18n from "@solid-primitives/i18n"
import { createResource, createSignal } from "solid-js"
import { DEFAULT_LOCALE, LOCALE_VERSION, resolveInitialLocale } from "./locale"
export { i18n }

// glob search by Vite
const langs = import.meta.glob("~/lang/*/index.json", {
  eager: true,
  import: "lang",
})

// glob search for all entry.ts files
const entryModules = import.meta.glob<{ dict: RawDictionary }>(
  "~/lang/*/entry.ts",
)

// all available languages
export const languages = Object.keys(langs).map((langPath) => {
  const langCode = langPath.split("/")[3]
  const langName = langs[langPath] as string
  return { code: langCode, lang: langName }
})

// Default language: English. Only the en dictionary is shipped, so stale
// stored preferences (such as "id") are ignored by resolveInitialLocale.
const defaultLang = DEFAULT_LOCALE

// One-time migration: clear old language preference so the new default takes effect
const LANG_VERSION_KEY = "lang-version"
const CURRENT_LANG_VERSION = LOCALE_VERSION
if (localStorage.getItem(LANG_VERSION_KEY) !== CURRENT_LANG_VERSION) {
  localStorage.removeItem("lang")
  localStorage.setItem(LANG_VERSION_KEY, CURRENT_LANG_VERSION)
}

// Get initial language from localStorage or fallback to defaultLang
export let initialLang = resolveInitialLocale(
  localStorage.getItem("lang"),
  languages.map((lang) => lang.code),
) as Lang

// Type imports
// use `type` to not include the actual dictionary in the bundle
import type * as en from "~/lang/en/entry"

export type Lang = keyof typeof langs
export type RawDictionary = typeof en.dict
export type Dictionary = i18n.Flatten<RawDictionary>

// English dictionary cache for fallback
let enDictCache: Dictionary | null = null

const fetchEnDict = async (): Promise<Dictionary> => {
  if (!enDictCache) {
    const dict: RawDictionary = (await import("~/lang/en/entry")).dict
    enDictCache = i18n.flatten(dict)
  }
  return enDictCache
}

// Fetch and flatten the dictionary, with English fallback
const fetchDictionary = async (locale: Lang): Promise<Dictionary> => {
  try {
    const dict: RawDictionary = (await import(`~/lang/${locale}/entry.ts`)).dict
    const flatDict = i18n.flatten(dict)

    // If not English, merge with English as fallback (English keys underneath, locale on top)
    if (locale !== "en") {
      const enDict = await fetchEnDict()
      return { ...enDict, ...flatDict } as Dictionary
    }

    return flatDict
  } catch (err) {
    // Missing/unavailable locale falls back silently to English instead of
    // emitting a console error on every navigation.
    if (locale !== "en") {
      return await fetchEnDict()
    }
    throw new Error(`Failed to load dictionary for ${locale}`, {
      cause: err,
    })
  }
}

// Signals to track current language and dictionary state
export const [currentLang, setCurrentLang] = createSignal<Lang>(initialLang)

export const [dict] = createResource(currentLang, fetchDictionary)

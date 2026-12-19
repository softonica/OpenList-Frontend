import test from "node:test"
import assert from "node:assert/strict"
import {
  DEFAULT_LOCALE,
  LOCALE_VERSION,
  resolveInitialLocale,
  // @ts-expect-error TS5097
} from "./locale.ts"

test("default locale is an available build locale", () => {
  assert.equal(DEFAULT_LOCALE, "en")
})

test("resolveInitialLocale falls back to the default for unavailable stored locales", () => {
  assert.equal(resolveInitialLocale("id", ["en"]), "en")
  assert.equal(resolveInitialLocale("en", ["en"]), "en")
  assert.equal(resolveInitialLocale(null, ["en"]), "en")
  assert.equal(resolveInitialLocale("en", ["en", "id"]), "en")
})

test("locale version bumped to clear stale stored id preference", () => {
  assert.notEqual(LOCALE_VERSION, "3")
})

// Default language is English because only the en dictionary ships in this
// build. resolveInitialLocale guards against stale stored values such as "id".
export const DEFAULT_LOCALE = "en"
export const LOCALE_VERSION = "4"

export function resolveInitialLocale(
  stored: string | null | undefined,
  available: readonly string[],
): string {
  if (stored && available.includes(stored)) {
    return stored
  }
  if (available.includes(DEFAULT_LOCALE)) {
    return DEFAULT_LOCALE
  }
  return available[0] ?? DEFAULT_LOCALE
}

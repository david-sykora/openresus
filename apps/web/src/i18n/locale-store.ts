import type { KeyValueStore } from "../services/app-services.js";

/** `localStorage` key of the chosen UI language. */
export const LOCALE_STORAGE_KEY = "openresus.locale";

/**
 * The stored locale when it is one this app has a catalogue for.
 * `undefined` when nothing is stored or the stored tag is not a catalogue.
 */
export function storedLocale(
  store: KeyValueStore,
  available: readonly string[],
): string | undefined {
  const value = store.getItem(LOCALE_STORAGE_KEY);
  if (value === null) {
    return undefined;
  }
  return available.find((locale) => locale === value);
}

/** Remembers `locale` so the next page load uses it before the browser languages. */
export function rememberLocale(store: KeyValueStore, locale: string): void {
  store.setItem(LOCALE_STORAGE_KEY, locale);
}

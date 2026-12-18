import { FALLBACK_LOCALE } from "@openresus/i18n/entry";

function languageOf(tag: string): string {
  return tag.replace(/-.*$/, "");
}

/**
 * Picks the UI locale: the first preferred language (in the browser's order)
 * that has a catalogue, either exactly (`cs`) or by its language part
 * (`cs-CZ` gives `cs`); otherwise the fallback locale.
 *
 * @param preferred - Language tags in order of preference, for example `navigator.languages`.
 * @param available - Locales that have a catalogue.
 */
export function resolveLocale(preferred: readonly string[], available: readonly string[]): string {
  for (const tag of preferred) {
    const wanted = tag.toLowerCase();
    const exact = available.find((locale) => locale.toLowerCase() === wanted);
    const byLanguage = available.find((locale) => locale.toLowerCase() === languageOf(wanted));
    const match = exact ?? byLanguage;
    if (match !== undefined) {
      return match;
    }
  }
  return FALLBACK_LOCALE;
}

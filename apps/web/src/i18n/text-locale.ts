import { TEXT_LOCALES } from "@openresus/protocol";
import type { TextLocale } from "@openresus/protocol";

/**
 * The language of the texts of a scenario for a language of the app: the app language when
 * it is one of `TEXT_LOCALES`, English for any other.
 *
 * @param appLocale - The language tag of the app, for example `cs`.
 * @returns The language of the scenario texts.
 */
export function textLocaleOf(appLocale: string): TextLocale {
  return TEXT_LOCALES.find((candidate) => candidate === appLocale) ?? "en";
}

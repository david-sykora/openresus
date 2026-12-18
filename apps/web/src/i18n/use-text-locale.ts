import type { TextLocale } from "@openresus/protocol";

import { textLocaleOf } from "./text-locale.js";
import { useTranslator } from "./translator-context.js";

import type { Accessor } from "solid-js";

/**
 * The language of the scenario texts the page shows, as a reactive accessor: it follows the
 * language of the app, so a component that reads it renders again when the language changes.
 *
 * @returns The accessor.
 */
export function useTextLocale(): Accessor<TextLocale> {
  const translator = useTranslator();
  return (): TextLocale => textLocaleOf(translator.locale);
}

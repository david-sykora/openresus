import { createContext, useContext } from "solid-js";

import type { Translator } from "@openresus/i18n";
import { createTranslator, entryCatalogues } from "@openresus/i18n/entry";

/**
 * The translator components use; English over the entry catalogues (what the landing page needs)
 * until an app root provides another one.
 */
export const TranslatorContext = createContext<Translator>(
  createTranslator({ locale: "en", catalogues: entryCatalogues }),
);

/** Returns the translator of the nearest `TranslatorContext.Provider`. */
export function useTranslator(): Translator {
  return useContext(TranslatorContext);
}

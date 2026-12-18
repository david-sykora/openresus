import { createContext, useContext } from "solid-js";

import { FALLBACK_LOCALE } from "@openresus/i18n/entry";

import type { Accessor } from "solid-js";

/** The UI language and the way to change it. The choice is stored by the app root. */
export interface LocaleChoice {
  /** The active locale. */
  readonly locale: Accessor<string>;
  /** Stores `locale` and applies it without reloading the page. */
  readonly setLocale: (locale: string) => void;
  /**
   * Counts up when a change of language was refused, because the texts of the new language could not
   * be loaded; the language switch then shows the active language again (LB-03).
   */
  readonly refusals: Accessor<number>;
}

const fallback: LocaleChoice = {
  locale: () => FALLBACK_LOCALE,
  refusals: () => 0,
  setLocale: () => {
    // Components rendered outside the app root keep the fallback locale.
  },
};

/** The language choice. English, and a no-op setter, until the app root provides one. */
export const LocaleContext = createContext<LocaleChoice>(fallback);

/** Returns the language choice of the nearest provider. */
export function useLocaleChoice(): LocaleChoice {
  return useContext(LocaleContext);
}

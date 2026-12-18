import { createMemo } from "solid-js";

import type { Catalogues, MissingTranslation, Translator } from "@openresus/i18n";
import { createTranslator } from "@openresus/i18n/entry";

import type { Accessor } from "solid-js";

/**
 * A translator whose `t` reads `locale` and `catalogues`, so a component that calls `t` during
 * render updates when the language changes or the catalogues arrive, without a reload.
 *
 * @param locale - The active language.
 * @param catalogues - The catalogues known now.
 * @param onMissing - Called for a key that has no text in the active language; tests use it to prove
 * that no key is missing.
 */
export function createReactiveTranslator(
  locale: Accessor<string>,
  catalogues: Accessor<Catalogues>,
  onMissing?: (event: MissingTranslation) => void,
): Translator {
  const current = createMemo(() =>
    createTranslator({
      locale: locale(),
      catalogues: catalogues(),
      ...(onMissing === undefined ? {} : { onMissing }),
    }),
  );
  return {
    get locale(): string {
      return current().locale;
    },
    t: (...args: Parameters<Translator["t"]>): string => current().t(...args),
    formatNumber: (value: number, options?: Intl.NumberFormatOptions): string => {
      const translator = current();
      return options === undefined
        ? translator.formatNumber(value)
        : translator.formatNumber(value, options);
    },
    formatDateTime: (value: Date | number, options?: Intl.DateTimeFormatOptions): string => {
      const translator = current();
      return options === undefined
        ? translator.formatDateTime(value)
        : translator.formatDateTime(value, options);
    },
  };
}

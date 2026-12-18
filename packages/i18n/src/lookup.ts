import { flattenCatalogue } from "./flatten.js";

import type { Catalogues, Message } from "./catalogue-types.js";
import type { ParamValues } from "./interpolate.js";

/** Finds the text of a key in a locale, choosing the plural form where the message has one. */
export interface TextLookup {
  /** The text for `key` in `locale`, or undefined when the locale has no usable text for it. */
  readonly find: (
    locale: string,
    key: string,
    params: ParamValues | undefined,
  ) => string | undefined;
}

function selectText(
  message: Message | undefined,
  params: ParamValues | undefined,
  rules: Intl.PluralRules,
): string | undefined {
  if (message === undefined || typeof message === "string") {
    return message;
  }
  const count = params?.["count"];
  return message.get(typeof count === "number" ? rules.select(count) : "other");
}

/**
 * Creates a lookup over `catalogues`. Catalogues are flattened and plural rules
 * created on first use of a locale and kept for the lifetime of the lookup.
 */
export function createTextLookup(catalogues: Catalogues): TextLookup {
  const byLocale = new Map(Object.entries(catalogues));
  const stores = new Map<string, ReadonlyMap<string, Message>>();
  const rulesByLocale = new Map<string, Intl.PluralRules>();
  const storeOf = (locale: string): ReadonlyMap<string, Message> => {
    const cached = stores.get(locale);
    if (cached !== undefined) {
      return cached;
    }
    const store = flattenCatalogue(byLocale.get(locale) ?? {});
    stores.set(locale, store);
    return store;
  };
  const rulesOf = (locale: string): Intl.PluralRules => {
    const cached = rulesByLocale.get(locale);
    if (cached !== undefined) {
      return cached;
    }
    const rules = new Intl.PluralRules(locale);
    rulesByLocale.set(locale, rules);
    return rules;
  };
  return {
    find: (locale, key, params) => selectText(storeOf(locale).get(key), params, rulesOf(locale)),
  };
}

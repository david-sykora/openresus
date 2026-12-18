/** The plural categories defined by `Intl.PluralRules`, in the order CLDR lists them. */
export const PLURAL_CATEGORIES = ["zero", "one", "two", "few", "many", "other"] as const;

/** A key of a plural message object. */
export type PluralCategory = (typeof PLURAL_CATEGORIES)[number];

const CATEGORY_NAMES: ReadonlySet<string> = new Set(PLURAL_CATEGORIES);

/** True when `name` is one of the `Intl.PluralRules` categories, the only keys of a plural message. */
export function isPluralCategory(name: string): name is PluralCategory {
  return CATEGORY_NAMES.has(name);
}

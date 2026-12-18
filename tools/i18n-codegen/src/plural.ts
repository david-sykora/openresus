import { PLURAL_CATEGORIES } from "@openresus/i18n/syntax";
import type { PluralCategory } from "@openresus/i18n/syntax";

import { I18nCodegenError } from "./errors.js";

/** True when `locale` is a well-formed BCP 47 language tag that `Intl` can use. */
export function isValidLocale(locale: string): boolean {
  try {
    return (
      Intl.getCanonicalLocales(locale).length === 1 &&
      Intl.PluralRules.supportedLocalesOf(locale).length === 1
    );
  } catch (error: unknown) {
    // `Intl.getCanonicalLocales` throws a RangeError for a malformed tag; that means "invalid".
    if (error instanceof RangeError) {
      return false;
    }
    throw error;
  }
}

/**
 * The categories a plural message must provide so every number of `locale`
 * has a text, according to `Intl.PluralRules`.
 *
 * Throws `I18nCodegenError` when `locale` is not a valid locale.
 */
export function requiredPluralCategories(locale: string): readonly PluralCategory[] {
  if (!isValidLocale(locale)) {
    throw new I18nCodegenError(`"${locale}" is not a locale supported by Intl.PluralRules`);
  }
  const available = new Set<string>(
    new Intl.PluralRules(locale).resolvedOptions().pluralCategories,
  );
  return PLURAL_CATEGORIES.filter((category) => available.has(category));
}

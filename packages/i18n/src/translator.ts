import { I18nError } from "./errors.js";
import { interpolate, isParamValues } from "./interpolate.js";
import { createTextLookup } from "./lookup.js";

import type { Catalogues } from "./catalogue-types.js";
import type { ParamValues } from "./interpolate.js";
import type { TranslationParams } from "./keys.generated.js";

/** The locale used when a translation is missing. */
export const FALLBACK_LOCALE = "en";

/**
 * Every way `t` can be called, as a union of argument lists: for a key without
 * placeholders just the key, for a key with placeholders the key and exactly one
 * parameter object holding every placeholder.
 */
export type TranslateArguments<TParamMap extends object> = {
  readonly [TKey in keyof TParamMap & string]: keyof TParamMap[TKey] extends never
    ? [key: TKey]
    : [key: TKey, params: TParamMap[TKey]];
}[keyof TParamMap & string];

/** Reported through `onMissing` when a key has no usable text in the requested locale. */
export interface MissingTranslation {
  /** The translation key that was requested. */
  readonly key: string;
  /** The locale the translation was requested in. */
  readonly locale: string;
}

/** Options of {@link createTranslator}. */
export interface TranslatorOptions {
  /** BCP 47 tag of the language to translate to. */
  readonly locale: string;
  /** All catalogues; the translator reads the ones for `locale` and `fallbackLocale`. */
  readonly catalogues: Catalogues;
  /** Locale whose text is used when `locale` lacks a key. Defaults to `"en"`. */
  readonly fallbackLocale?: string;
  /** Called every time a requested key is missing in `locale`. */
  readonly onMissing?: (event: MissingTranslation) => void;
}

/**
 * Translates keys and formats numbers and dates for one locale.
 *
 * @typeParam TParamMap - Maps each key to the parameters it needs; the generated
 * `TranslationParams` unless a test supplies its own.
 */
export interface Translator<TParamMap extends object = TranslationParams> {
  /** The locale this translator formats for. */
  readonly locale: string;
  /**
   * Returns the text for `key` with placeholders replaced. Parameters are
   * required exactly when the message has placeholders. Plural messages select
   * the text with `Intl.PluralRules` from `count`. Number parameters are
   * inserted formatted for the locale (`1.5` becomes `1,5` in Czech); string
   * parameters are inserted as given. A missing translation falls
   * back to the fallback locale and calls `onMissing`; this never throws.
   */
  readonly t: (...args: TranslateArguments<TParamMap>) => string;
  /** Formats a number with `Intl.NumberFormat` for the locale. */
  readonly formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  /**
   * Formats a date or a timestamp (milliseconds since the epoch) with
   * `Intl.DateTimeFormat` for the locale. Throws `I18nError` `INVALID_DATE` for
   * a value that is not a finite time.
   */
  readonly formatDateTime: (value: Date | number, options?: Intl.DateTimeFormatOptions) => string;
}

function assertLocale(locale: string): void {
  try {
    Intl.getCanonicalLocales(locale);
  } catch (error: unknown) {
    // Intl rejects a malformed tag with a RangeError; it is mapped to the package error.
    if (error instanceof RangeError) {
      throw new I18nError("INVALID_LOCALE", `"${locale}" is not a valid BCP 47 locale tag`);
    }
    throw error;
  }
}

/**
 * Creates a translator for one locale.
 *
 * The generic parameter exists so tests can supply their own key and parameter
 * map; application code uses the default.
 */
export function createTranslator<TParamMap extends object = TranslationParams>(
  options: TranslatorOptions,
): Translator<TParamMap> {
  const fallbackLocale = options.fallbackLocale ?? FALLBACK_LOCALE;
  assertLocale(options.locale);
  assertLocale(fallbackLocale);
  const lookup = createTextLookup(options.catalogues);
  let numberFormat: Intl.NumberFormat | undefined;
  const formatNumber = (value: number, formatOptions?: Intl.NumberFormatOptions): string => {
    if (formatOptions !== undefined) {
      return new Intl.NumberFormat(options.locale, formatOptions).format(value);
    }
    numberFormat ??= new Intl.NumberFormat(options.locale);
    return numberFormat.format(value);
  };
  const translate = (key: string, params: ParamValues | undefined): string => {
    const fill = (text: string): string =>
      interpolate(text, params, (value: number): string => formatNumber(value));
    const own = lookup.find(options.locale, key, params);
    if (own !== undefined) {
      return fill(own);
    }
    options.onMissing?.({ key, locale: options.locale });
    const fallback =
      options.locale === fallbackLocale ? undefined : lookup.find(fallbackLocale, key, params);
    return fallback === undefined ? key : fill(fallback);
  };
  return {
    locale: options.locale,
    t: (...args: TranslateArguments<TParamMap>): string => {
      const [key, params]: readonly unknown[] = args;
      return translate(String(key), isParamValues(params) ? params : undefined);
    },
    formatNumber,
    formatDateTime: (value: Date | number, formatOptions?: Intl.DateTimeFormatOptions): string => {
      const time = typeof value === "number" ? value : value.getTime();
      if (!Number.isFinite(time)) {
        throw new I18nError("INVALID_DATE", "formatDateTime needs a finite time value");
      }
      return new Intl.DateTimeFormat(options.locale, formatOptions).format(time);
    },
  };
}

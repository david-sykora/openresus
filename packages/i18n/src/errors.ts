import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of an {@link I18nError}.
 *
 * - `INVALID_LOCALE`: a locale is not a well-formed BCP 47 language tag.
 * - `INVALID_DATE`: a value passed to `formatDateTime` is not a finite time.
 * - `UNKNOWN_LOCALE`: `loadCatalogue` was asked for a locale that has no catalogue.
 */
export type I18nErrorCode = "INVALID_LOCALE" | "INVALID_DATE" | "UNKNOWN_LOCALE";

/**
 * Error thrown when the translator is created or used incorrectly. A valid
 * translation key never causes an error.
 *
 * Branch on {@link I18nError.code}, never on the message text.
 */
export class I18nError extends AppError<I18nErrorCode> {}

/**
 * Typed message catalogues and the translation function.
 *
 * @packageDocumentation
 */
export { catalogues } from "./catalogues.generated.js";
export type { Catalogue, Catalogues, MessageTree } from "./catalogue-types.js";
export { extractPlaceholders } from "./syntax/index.js";
export type { TranslationKey, TranslationParams } from "./keys.generated.js";
export { FALLBACK_LOCALE, createTranslator } from "./translator.js";
export type {
  MissingTranslation,
  TranslateArguments,
  Translator,
  TranslatorOptions,
} from "./translator.js";

/**
 * Message syntax: placeholders and plural categories. Pure functions with no
 * imports of catalogue data, so tools can check catalogues without loading
 * them.
 *
 * @packageDocumentation
 */
export {
  COUNT_PLACEHOLDER,
  extractPlaceholders,
  findSyntaxError,
  replacePlaceholders,
} from "./message.js";
export { PLURAL_CATEGORIES, isPluralCategory } from "./plural.js";
export type { PluralCategory } from "./plural.js";

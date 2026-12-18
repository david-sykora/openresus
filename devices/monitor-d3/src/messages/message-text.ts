import type { Translator } from "@openresus/i18n";

import { plainText } from "../plain-text.js";
import { specOf } from "./message-catalogue.js";

/**
 * The text of a message of the catalogue in the language of the profile in force (D3-MSG-011).
 *
 * @param key - The key of the message.
 * @param i18n - Translator of the screen language.
 * @returns The text; the key itself for a key that is not in the catalogue.
 */
export function messageText(key: string, i18n: Translator): string {
  const spec = specOf(key);
  return spec === undefined ? key : plainText(i18n, spec.textKey);
}

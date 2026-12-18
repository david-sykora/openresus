import type { Translator } from "@openresus/i18n";

import { plainText } from "../plain-text.js";
import { specOf } from "./message-catalogue.js";

import type { MessageKey } from "./message-catalogue.js";

/**
 * The text of a message of the catalogue in the language of the session (B8-MSG-009).
 *
 * @param key - The message.
 * @param i18n - Translator of the session language.
 * @returns The text; the key itself for a key that is not in the catalogue.
 */
export function messageText(key: MessageKey, i18n: Translator): string {
  const spec = specOf(key);
  return spec === undefined ? key : plainText(i18n, spec.textKey);
}

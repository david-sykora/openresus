import type { Translator } from "@openresus/i18n";

import { rhythmName } from "../shell/message-keys.js";

/** Translates one key. */
type Translate = Translator["t"];

const WORD_START_PATTERN = /-([a-z0-9])/gu;

/**
 * The name of a rhythm for its id (`vf-coarse`): the catalogue name this panel knows, else the id.
 *
 * @param t - The page translator.
 * @param rhythmId - A rhythm id of the catalogue.
 */
export function rhythmText(t: Translate, rhythmId: string): string {
  const camel = rhythmId.replace(WORD_START_PATTERN, (_match, letter: string) =>
    letter.toUpperCase(),
  );
  return rhythmName(t, `physiology.rhythm.${camel}`) ?? rhythmId;
}

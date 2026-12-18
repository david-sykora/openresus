import { SESSION_CODE_ALPHABET, SESSION_CODE_LENGTH, SessionCodeSchema } from "@openresus/protocol";
import type { SessionCode } from "@openresus/protocol";

import type { SecureRandom } from "./secure-random.js";

/** Number of codes tried for one new session before giving up with `conflict`. */
export const MAX_CODE_ATTEMPTS = 10;

/**
 * Draws a session code: {@link SESSION_CODE_LENGTH} characters, each chosen
 * uniformly from {@link SESSION_CODE_ALPHABET} with the secure random source
 * (SE-03). It does not check whether the code is taken.
 *
 * @param random - Secure random source.
 * @returns The code.
 */
export function generateSessionCode(random: SecureRandom): SessionCode {
  let code = "";
  for (let index = 0; index < SESSION_CODE_LENGTH; index += 1) {
    code += SESSION_CODE_ALPHABET.charAt(random.int(SESSION_CODE_ALPHABET.length));
  }
  return SessionCodeSchema.parse(code);
}

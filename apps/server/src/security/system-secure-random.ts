import { randomBytes, randomInt, randomUUID } from "node:crypto";

import type { SecureRandom } from "../domain/sessions/secure-random.js";

/**
 * The production {@link SecureRandom}: `crypto.randomInt`, `crypto.randomBytes`
 * and `crypto.randomUUID`. Only the process edge (`main.ts`) hands it to the
 * application.
 */
export const systemSecureRandom: SecureRandom = {
  int: (maxExclusive: number): number => randomInt(maxExclusive),
  bytes: (length: number): Uint8Array => new Uint8Array(randomBytes(length)),
  uuid: (): string => randomUUID(),
};

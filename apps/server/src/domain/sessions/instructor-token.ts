import { createHash, timingSafeEqual } from "node:crypto";

import { InstructorTokenSchema } from "@openresus/protocol";
import type { InstructorToken } from "@openresus/protocol";

import type { SecureRandom } from "./secure-random.js";

/** Number of random bytes in an instructor token (256 bits). */
export const INSTRUCTOR_TOKEN_BYTES = 32;

/**
 * Creates an instructor token: {@link INSTRUCTOR_TOKEN_BYTES} random bytes as
 * unpadded base64url (SE-02). The plain token is returned to the creator once
 * and never stored or logged.
 *
 * @param random - Secure random source.
 * @returns The token.
 */
export function generateInstructorToken(random: SecureRandom): InstructorToken {
  const bytes = random.bytes(INSTRUCTOR_TOKEN_BYTES);
  return InstructorTokenSchema.parse(Buffer.from(bytes).toString("base64url"));
}

/**
 * Hashes a token with SHA-256. The result is 64 lower case hexadecimal
 * characters and is the only form of the token that is stored. A random
 * 256-bit token needs no salt or slow hash.
 *
 * @param token - The plain token (or any string offered as one).
 * @returns The hash.
 */
export function hashInstructorToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * Checks a token against a stored hash in constant time (`timingSafeEqual`,
 * SE-02). A stored hash that is not a SHA-256 digest never matches.
 *
 * @param candidate - The token a client sent.
 * @param storedHash - The hash stored for the session.
 * @returns `true` when `candidate` hashes to `storedHash`.
 */
export function verifyInstructorToken(candidate: string, storedHash: string): boolean {
  const actual = createHash("sha256").update(candidate, "utf8").digest();
  const expected = Buffer.from(storedHash, "hex");
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}

import { InstructorTokenSchema, SessionCodeSchema, SessionIdSchema } from "@openresus/protocol";

import type { SecureRandom } from "../../apps/server/src/domain/sessions/secure-random.js";

/**
 * Session id every e2e session receives. It is a version-4 UUID so the protocol
 * schema accepts it, and it never changes between tests.
 */
export const FIXED_SESSION_ID = SessionIdSchema.parse("11111111-1111-4111-8111-111111111111");

/** Session code of {@link fixedSecureRandom}: index 0 of the alphabet, six times. */
export const FIXED_SESSION_CODE = SessionCodeSchema.parse("AAAAAA");

/** Byte repeated in every instructor token, so the token does not depend on the test order. */
const TOKEN_BYTE = 0x3c;

/** Bytes in an instructor token. */
const TOKEN_BYTES = 32;

/**
 * A {@link SecureRandom} that returns the same values on every call.
 * The e2e server ends and deletes the previous session before creating the next
 * one, so the active-code index and the session id do not collide.
 */
export const fixedSecureRandom: SecureRandom = {
  int(): number {
    return 0;
  },
  bytes(length: number): Uint8Array {
    return new Uint8Array(length).fill(TOKEN_BYTE);
  },
  uuid(): string {
    return FIXED_SESSION_ID;
  },
};

/** Instructor token {@link fixedSecureRandom} produces for a new session. */
export const FIXED_INSTRUCTOR_TOKEN = InstructorTokenSchema.parse(
  Buffer.from(fixedSecureRandom.bytes(TOKEN_BYTES)).toString("base64url"),
);

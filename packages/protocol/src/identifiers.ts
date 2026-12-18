import { z } from "zod";

/**
 * Version of the wire protocol. Clients send it on join; the server refuses a
 * mismatch with the `protocolMismatch` error code. Every breaking change to a
 * schema in this package bumps it.
 */
export const PROTOCOL_VERSION = 31;

/** Characters a session code is made of (no `0`, `O`, `1`, `I`, `L`). */
export const SESSION_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Number of characters of a session code. */
export const SESSION_CODE_LENGTH = 6;

/** Number of characters of an instructor token (32 random bytes as unpadded base64url). */
export const INSTRUCTOR_TOKEN_LENGTH = 43;

// Literal patterns (no RegExp constructor); the tests tie them to the constants above.
const SESSION_CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/u;
const INSTRUCTOR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/u;

/**
 * Protocol version number sent by a client on join and reported by the server
 * (a positive integer). Any positive integer is accepted by the schema so the
 * server can answer a mismatch with `protocolMismatch` instead of
 * `invalidPayload`; comparing with {@link PROTOCOL_VERSION} is the caller's job.
 */
export const ProtocolVersionSchema = z.int().positive();

/** Identifier of a device model that can take part in a session. */
export const DeviceIdSchema = z.enum([
  "monitor-l15",
  "monitor-c3",
  "monitor-b8",
  "monitor-d3",
  "monitor-g1",
]);

/** Server-assigned identifier of a session (UUID). */
export const SessionIdSchema = z.uuid().brand<"SessionId">();

const ASCII_LOWER_CASE = /[a-z]/gu;

/** Upper-cases the letters a-z only, so no other character can turn into an alphabet character. */
function upperCaseAsciiLetters(value: string): string {
  return value.replace(ASCII_LOWER_CASE, (letter) => letter.toUpperCase());
}

/**
 * Short code a device uses to join a session: {@link SESSION_CODE_LENGTH}
 * characters from {@link SESSION_CODE_ALPHABET}. Trainees type codes by hand,
 * so the letters a-z are accepted and upper-cased before the alphabet check
 * (`ab3k9q` parses to `AB3K9Q`); the parsed value is always upper case.
 * Characters outside the alphabet (including `0`, `O`, `1`, `I`, `L`) are
 * still rejected, in either case.
 */
export const SessionCodeSchema = z
  .string()
  .check(z.overwrite(upperCaseAsciiLetters))
  .regex(SESSION_CODE_PATTERN)
  .brand<"SessionCode">();

/**
 * Secret that authorises instructor access to one session: 32 random bytes
 * encoded as unpadded base64url ({@link INSTRUCTOR_TOKEN_LENGTH} characters).
 * Never log it.
 */
export const InstructorTokenSchema = z
  .string()
  .regex(INSTRUCTOR_TOKEN_PATTERN)
  .brand<"InstructorToken">();

/** Identifier of one device within a session (UUID). */
export const DeviceInstanceIdSchema = z.uuid().brand<"DeviceInstanceId">();

/** Identifier a browser client generates for itself (UUID). */
export const ClientIdSchema = z.uuid().brand<"ClientId">();

/** Integer milliseconds since the session started (the server's time base), never negative. */
export const SessionTimeMsSchema = z.int().nonnegative().brand<"SessionTimeMs">();

/** Protocol version number (see {@link ProtocolVersionSchema}). */
export type ProtocolVersion = z.infer<typeof ProtocolVersionSchema>;

/** Identifier of a device model. */
export type DeviceId = z.infer<typeof DeviceIdSchema>;

/** Branded session identifier. */
export type SessionId = z.infer<typeof SessionIdSchema>;

/** Branded session code. */
export type SessionCode = z.infer<typeof SessionCodeSchema>;

/** Branded instructor token. */
export type InstructorToken = z.infer<typeof InstructorTokenSchema>;

/** Branded device instance identifier. */
export type DeviceInstanceId = z.infer<typeof DeviceInstanceIdSchema>;

/** Branded client identifier. */
export type ClientId = z.infer<typeof ClientIdSchema>;

/** Branded session time in milliseconds. */
export type SessionTimeMs = z.infer<typeof SessionTimeMsSchema>;

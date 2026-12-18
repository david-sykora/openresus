import type { Clock } from "@openresus/device-sdk";
import { SessionTimeMsSchema } from "@openresus/protocol";
import type { SessionTimeMs } from "@openresus/protocol";

/**
 * Reads the session time for the actions the device reports to the server. The device clock is the
 * session clock.
 *
 * @param clock - The session clock.
 * @returns The clock time in whole milliseconds, never negative.
 */
export function sessionTimeOf(clock: Clock): SessionTimeMs {
  return sessionTimeAt(clock.now());
}

/**
 * Reads a session time for an action from a time of the clock already read (the time of a result
 * that a step handled at its own moment).
 *
 * @param clockMs - The session time in milliseconds.
 * @returns The time in whole milliseconds, never negative.
 */
export function sessionTimeAt(clockMs: number): SessionTimeMs {
  return SessionTimeMsSchema.parse(Math.max(0, Math.round(clockMs)));
}

import type { Clock } from "@openresus/kernel";
import { SessionTimeMsSchema } from "@openresus/protocol";
import type { SessionTimeMs } from "@openresus/protocol";

/**
 * Reads the session time for the actions the device reports to the server. The
 * device clock is the session clock.
 *
 * @param clock - The session clock.
 * @returns The clock time in whole milliseconds, never negative.
 */
export function sessionTimeOf(clock: Clock): SessionTimeMs {
  return sessionTimeFromMs(clock.now());
}

/**
 * Makes a session time from a number of milliseconds for the actions the device reports.
 *
 * @param ms - A time in milliseconds; a fraction is rounded.
 * @returns The time in whole milliseconds, never negative.
 */
export function sessionTimeFromMs(ms: number): SessionTimeMs {
  return SessionTimeMsSchema.parse(Math.max(0, Math.round(ms)));
}

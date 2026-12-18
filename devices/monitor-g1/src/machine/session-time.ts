import type { Clock } from "@openresus/device-sdk";
import { SessionTimeMsSchema } from "@openresus/protocol";
import type { SessionTimeMs } from "@openresus/protocol";

/**
 * Turns a time on the session clock into the whole milliseconds an action carries (G1-PLT-003).
 *
 * @param ms - A session time in milliseconds.
 * @returns The time in whole milliseconds, never negative.
 */
export function sessionTimeAt(ms: number): SessionTimeMs {
  return SessionTimeMsSchema.parse(Math.max(0, Math.round(ms)));
}

/**
 * Reads the session time for the actions the device reports to the server (G1-PLT-003). The device
 * clock is the session clock.
 *
 * @param clock - The session clock.
 * @returns The clock time in whole milliseconds, never negative.
 */
export function sessionTimeOf(clock: Clock): SessionTimeMs {
  return sessionTimeAt(clock.now());
}

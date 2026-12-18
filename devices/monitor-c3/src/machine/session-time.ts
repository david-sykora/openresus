import type { Clock } from "@openresus/kernel";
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
  return SessionTimeMsSchema.parse(Math.max(0, Math.round(clock.now())));
}

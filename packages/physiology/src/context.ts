import type { Clock, Rng } from "@openresus/kernel";
import { SessionTimeMsSchema } from "@openresus/protocol";
import type { SessionTimeMs } from "@openresus/protocol";

import { PhysiologyError } from "./physiology-error.js";

import type { PatientCatalogue } from "./catalogue.js";

/**
 * Everything the model needs from outside when a command or a device action
 * arrives. The model reads no other source of time or randomness.
 */
export interface PatientContext {
  /** Rhythms and presets the model may switch to. */
  readonly catalogue: PatientCatalogue;
  /** Session clock: `now()` is the session time in milliseconds. */
  readonly clock: Clock;
  /** Source of the seeds of new rhythms. */
  readonly rng: Rng;
}

/**
 * Checks that a number is a session time.
 *
 * @param ms - Candidate session time in milliseconds.
 * @returns The session time.
 * @throws {PhysiologyError} `INVALID_TIME` when `ms` is not a non-negative integer.
 */
export function toSessionTime(ms: number): SessionTimeMs {
  const parsed = SessionTimeMsSchema.safeParse(ms);
  if (!parsed.success) {
    throw new PhysiologyError(
      "INVALID_TIME",
      `Session time must be a non-negative integer, got ${String(ms)}`,
    );
  }
  return parsed.data;
}

/**
 * Current session time of a context: the clock's time, rounded down.
 *
 * @param context - The context.
 * @returns The session time in milliseconds.
 * @throws {PhysiologyError} `INVALID_TIME` when the clock's time is negative or not finite.
 */
export function sessionTimeNow(context: PatientContext): SessionTimeMs {
  return toSessionTime(Math.floor(context.clock.now()));
}

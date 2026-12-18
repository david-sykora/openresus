import { AUTO_MIN_GAP_MS, MS_PER_MIN } from "./nibp-constants.js";

import type { CycleTimeMin } from "./nibp-constants.js";
import type { NibpAuto, NibpInput } from "./nibp-model.js";

/**
 * The clock grid of NIBP Auto (B8-NBP-041 to B8-NBP-044): the automatic starts are the clock times
 * that are whole multiples of the cycle time counted from 0:00 of the local time of day, which the
 * information area shows. The starts are kept as times of the session clock.
 */
export interface CycleGrid {
  /** The cycle time in milliseconds; every cycle time divides a day. */
  readonly cycleMs: number;
  /** The local time of day minus the session clock in milliseconds. */
  readonly offsetMs: number;
}

/**
 * The cycle time in milliseconds.
 *
 * @param cycleMin - The cycle time in minutes (`2.5` is 150 s).
 * @returns Milliseconds.
 */
export function cycleMsOf(cycleMin: CycleTimeMin): number {
  return cycleMin * MS_PER_MIN;
}

/**
 * The grid of the settings in force.
 *
 * @param input - The NIBP settings and the offset of the local time.
 * @returns The grid.
 */
export function cycleGridOf(input: Pick<NibpInput, "settings" | "localOffsetMs">): CycleGrid {
  return { cycleMs: cycleMsOf(input.settings.cycleTimeMin), offsetMs: input.localOffsetMs };
}

/**
 * The first grid time after a time (5 min cycle at 4:02: 4:05; at 4:05: 4:10).
 *
 * @param timeMs - The clock time.
 * @param grid - The grid.
 * @returns The clock time of the grid.
 */
export function gridAfter(timeMs: number, { cycleMs, offsetMs }: CycleGrid): number {
  return (Math.floor((timeMs + offsetMs) / cycleMs) + 1) * cycleMs - offsetMs;
}

/**
 * The first grid time at or after a time.
 *
 * @param timeMs - The clock time.
 * @param grid - The grid.
 * @returns The clock time of the grid.
 */
export function gridAtOrAfter(timeMs: number, { cycleMs, offsetMs }: CycleGrid): number {
  return Math.ceil((timeMs + offsetMs) / cycleMs) * cycleMs - offsetMs;
}

/**
 * Settles the next automatic start against the 30 s rule (B8-NBP-042): a start that is due before
 * `nowMs` has passed during a measurement (or during STAT) and is not made up, so the next one is the
 * first grid time at least 30 s after the end of the last measurement; a start that is still ahead
 * waits until 30 s after that end when it would come sooner, and keeps its time otherwise.
 *
 * @param auto - NIBP Auto.
 * @param endedAt - The clock time the last measurement ended; `undefined` for none.
 * @param nowMs - The clock time of the settlement.
 * @param grid - The grid.
 * @returns NIBP Auto with its next start settled.
 */
export function settleAuto(
  auto: NibpAuto,
  endedAt: number | undefined,
  nowMs: number,
  grid: CycleGrid,
): NibpAuto {
  const earliest = endedAt === undefined ? Number.NEGATIVE_INFINITY : endedAt + AUTO_MIN_GAP_MS;
  const dueAt =
    auto.dueAt < nowMs
      ? gridAtOrAfter(Math.max(earliest, nowMs), grid)
      : Math.max(auto.dueAt, earliest);
  return { ...auto, dueAt };
}

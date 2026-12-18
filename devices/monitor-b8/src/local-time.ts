import type { Clock, WallClock } from "@openresus/kernel";

const MS_PER_MINUTE = 60_000;

/**
 * The local time that belongs to a time of the session clock, in milliseconds: whole days of it
 * start at local midnight in the time zone of the browser, so the time of day is read from it by
 * arithmetic alone (B8-SCR-023).
 */
export type LocalTimeOf = (clockMs: number) => number;

/**
 * The local time of day of the device (B8-SCR-023, B8-SET-034): the wall clock of the host in the
 * time zone of the browser. The wall clock is read once, so the local time runs with the session
 * clock from then on and never goes back; the whole millisecond keeps the clock grid of NIBP Auto
 * exact (B8-NBP-041).
 *
 * @param clock - The session clock.
 * @param wallClock - The wall clock of the host.
 * @returns The local time of a time of the session clock.
 */
export function createLocalTime(clock: Clock, wallClock: WallClock): LocalTimeOf {
  const originMs = Math.round(wallClock.nowEpochMs() - clock.now());
  return (clockMs) => {
    const epochMs = originMs + clockMs;
    return epochMs - new Date(epochMs).getTimezoneOffset() * MS_PER_MINUTE;
  };
}

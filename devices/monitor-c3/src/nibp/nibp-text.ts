import { localTimeOfDay } from "../local-time.js";

const SECONDS_PER_MINUTE = 60;

/** What the countdown and the last-result time show before there is a value (C3-NBP-014, C3-NBP-008). */
export const NO_TIME_TEXT = "--:--";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * A count of seconds as `MM:SS` (C3-NBP-014): the countdown to the next automatic measurement.
 *
 * @param seconds - The seconds, or `undefined` for none.
 * @returns For example `04:59`, or `--:--` for none.
 */
export function countdownText(seconds: number | undefined): string {
  if (seconds === undefined) {
    return NO_TIME_TEXT;
  }
  const whole = Math.max(0, Math.round(seconds));
  return `${pad(Math.floor(whole / SECONDS_PER_MINUTE))}:${pad(whole % SECONDS_PER_MINUTE)}`;
}

/**
 * The interval of the automatic measurement as `MM:SS` (C3-NBP-014): `05:00`, `60:00`.
 *
 * @param minutes - The interval in minutes.
 * @returns The text.
 */
export function intervalText(minutes: number): string {
  return countdownText(minutes * SECONDS_PER_MINUTE);
}

/**
 * The time of a result as `H:MM`, the hour without a leading zero (C3-NBP-010): `9:32`, `15:21`. It
 * is the local time of day like the one of the status/alarm line (C3-PWR-072).
 *
 * @param wallEpochMs - Wall clock time of the result in milliseconds since the epoch.
 * @returns The text.
 */
export function lastTimeText(wallEpochMs: number): string {
  const { hours, minutes } = localTimeOfDay(wallEpochMs);
  return `${String(hours)}:${pad(minutes)}`;
}

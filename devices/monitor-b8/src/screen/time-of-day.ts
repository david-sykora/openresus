/** Milliseconds in one second; the one constant of the device for it. */
export const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86_400;

/** The colon of the time shows for the first half of every second and hides for the other half (B8-SCR-024). */
export const COLON_HALF_PERIOD_MS = 500;

/** The time of day as `H:MM` (B8-SCR-023). */
export interface TimeOfDay {
  /** The hour, 0 to 23, without a leading zero. */
  readonly hours: string;
  /** The minutes, two digits. */
  readonly minutes: string;
}

/**
 * The time of day of a local time (B8-SCR-023).
 *
 * @param localMs - The local time in milliseconds; its days start at local midnight.
 * @returns The hour and the minutes.
 */
export function timeOfDay(localMs: number): TimeOfDay {
  const seconds = Math.floor(localMs / MS_PER_SECOND);
  const ofDay = ((seconds % SECONDS_PER_DAY) + SECONDS_PER_DAY) % SECONDS_PER_DAY;
  const hours = Math.floor(ofDay / SECONDS_PER_HOUR);
  const minutes = Math.floor((ofDay % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  return {
    hours: String(hours),
    minutes: String(minutes).padStart(2, "0"),
  };
}

/**
 * Whether the colon of the time is drawn: from :00.0 to :00.5 of every second of the session clock
 * (B8-SCR-024).
 *
 * @param clockMs - The session clock in milliseconds.
 * @returns `true` in the first half of a second.
 */
export function colonShownAt(clockMs: number): boolean {
  const withinSecond = ((clockMs % MS_PER_SECOND) + MS_PER_SECOND) % MS_PER_SECOND;
  return withinSecond < COLON_HALF_PERIOD_MS;
}

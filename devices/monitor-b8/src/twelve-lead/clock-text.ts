import { MS_PER_SECOND } from "../screen/time-of-day.js";

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86_400;
const DIGITS = 2;
/** The length of `YYYY-MM-DD`, the start of an ISO 8601 text. */
const ISO_DATE_LENGTH = 10;

function pad(value: number): string {
  return String(value).padStart(DIGITS, "0");
}

/**
 * The time of day as the device clock shows it in `Saved Reports` and as the shared view lists it:
 * `HH:MM:SS`, the local time of day like the clock of the information area (B8-L12-023).
 *
 * @param localMs - The local time in milliseconds; its days start at local midnight.
 * @returns For example `16:14:03`.
 */
export function clockTextOf(localMs: number): string {
  const seconds = Math.floor(localMs / MS_PER_SECOND);
  const ofDay = ((seconds % SECONDS_PER_DAY) + SECONDS_PER_DAY) % SECONDS_PER_DAY;
  const hours = Math.floor(ofDay / SECONDS_PER_HOUR);
  const minutes = Math.floor((ofDay % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  return `${pad(hours)}:${pad(minutes)}:${pad(ofDay % SECONDS_PER_MINUTE)}`;
}

/**
 * The local date as `Saved Reports` shows it, the same in every language (B8-L12-023, OQ-1491).
 *
 * @param localMs - The local time in milliseconds; its days start at local midnight.
 * @returns For example `2026-12-17`.
 */
export function dateTextOf(localMs: number): string {
  return new Date(localMs).toISOString().slice(0, ISO_DATE_LENGTH);
}

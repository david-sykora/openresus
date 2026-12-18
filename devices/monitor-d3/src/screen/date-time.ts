import type { MonitorD3SetupProfile } from "@openresus/protocol";

/** The orders of the date (`general.dateFormat`, D3-SET-013). */
export type DateFormat = MonitorD3SetupProfile["general"]["dateFormat"];

const MS_PER_SECOND = 1000;
const DIGITS_PER_FIELD = 2;
const YEAR_DIGITS = 4;

/** A number with leading zeros to the given width. */
function padded(value: number, width: number): string {
  return String(value).padStart(width, "0");
}

/**
 * The date and the time of the screen as one text (D3-PWR-093, D3-SET-013, D3-SET-061): the date in
 * the order of the format, one space, the time `hh:mm:ss` in 24 h with leading zeros. The text is the
 * local time of the host, in the time zone of the browser (OQ-2403); it changes when the whole second
 * changes.
 *
 * @param epochMs - Wall clock time in milliseconds since the epoch.
 * @param format - The order of the date.
 * @returns The text, for example `2020-08-14 16:08:45`.
 */
export function formatDateTime(epochMs: number, format: DateFormat): string {
  const date = new Date(Math.floor(epochMs / MS_PER_SECOND) * MS_PER_SECOND);
  const year = padded(date.getFullYear(), YEAR_DIGITS);
  const month = padded(date.getMonth() + 1, DIGITS_PER_FIELD);
  const day = padded(date.getDate(), DIGITS_PER_FIELD);
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((value) => padded(value, DIGITS_PER_FIELD))
    .join(":");
  switch (format) {
    case "yyyy-mm-dd":
      return `${year}-${month}-${day} ${time}`;
    case "mm-dd-yyyy":
      return `${month}-${day}-${year} ${time}`;
    case "dd-mm-yyyy":
      return `${day}-${month}-${year} ${time}`;
  }
}

const SECONDS_PER_MINUTE = 60;

/**
 * The runtime of the bottom row as `mm:ss` with leading zeros, whole seconds cut off (D3-SCR-051,
 * D3-PWR-090): from 100 minutes on the minutes take three digits (`100:00`).
 *
 * @param runtimeMs - The time since the switch-on turn in milliseconds, never negative.
 * @returns For example `00:42` or `100:00`.
 */
export function formatRuntime(runtimeMs: number): string {
  const seconds = Math.floor(runtimeMs / MS_PER_SECOND);
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  return `${padded(minutes, DIGITS_PER_FIELD)}:${padded(seconds % SECONDS_PER_MINUTE, DIGITS_PER_FIELD)}`;
}

/**
 * The local time of day as `hh:mm:ss` in 24 h (D3-EVT-008): the time part of {@link formatDateTime}.
 *
 * @param epochMs - Wall clock time in milliseconds since the epoch.
 * @returns For example `14:23:55`.
 */
export function formatTimeOfDay(epochMs: number): string {
  return formatDateTime(epochMs, "yyyy-mm-dd").slice("yyyy-mm-dd ".length);
}

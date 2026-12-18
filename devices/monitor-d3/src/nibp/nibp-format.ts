const DIGITS = 2;

/** The time shown before the first result since switch-on (D3-NBP-002). */
export const NIBP_NO_RESULT_TIME = "00:00";

/** A number with leading zeros to two digits. */
function padded(value: number): string {
  return String(value).padStart(DIGITS, "0");
}

/**
 * The time of the last result as `HH:MM` in 24 h: the local time of the host, like the date and
 * time of the top row (D3-NBP-001, OQ-2440).
 *
 * @param epochMs - Wall clock time of the result in milliseconds since the epoch.
 * @returns For example `16:08`.
 */
export function resultTimeText(epochMs: number): string {
  const time = new Date(epochMs);
  return `${padded(time.getHours())}:${padded(time.getMinutes())}`;
}

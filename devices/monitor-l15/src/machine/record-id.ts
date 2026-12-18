const TWO_DIGITS = 2;
const CENTURY = 100;

function twoDigits(value: number): string {
  return String(value).padStart(TWO_DIGITS, "0");
}

/**
 * Makes the ID of a patient record from the power-on time, `MMDDYYhhmmss`
 * (L15-PWR-005). The local time of the host is used (OQ-223).
 *
 * @param epochMs - Wall clock time in milliseconds since the Unix epoch.
 * @returns Month, day, year of the century, hour, minute and second, two digits each.
 */
export function recordIdFromEpochMs(epochMs: number): string {
  const date = new Date(epochMs);
  return [
    twoDigits(date.getMonth() + 1),
    twoDigits(date.getDate()),
    twoDigits(date.getFullYear() % CENTURY),
    twoDigits(date.getHours()),
    twoDigits(date.getMinutes()),
    twoDigits(date.getSeconds()),
  ].join("");
}

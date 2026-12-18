const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * A counter of the panel as text: `mm:ss`, and `hh:mm:ss` from 60 min (C3-MAN-013, C3-AED-022).
 *
 * @param totalSeconds - The seconds counted.
 * @returns The text, for example `01:06:08`.
 */
export function formatClock(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  const tail = `${twoDigits(minutes)}:${twoDigits(seconds)}`;
  return hours > 0 ? `${twoDigits(hours)}:${tail}` : tail;
}

const SECONDS_PER_MINUTE = 60;

/**
 * Formats a number of seconds as the counter of a message, `m:ss` (L15-MSG-008):
 * minutes without a leading zero, seconds with two digits (`0:39`). Fractions
 * are dropped and a negative value counts as 0.
 *
 * @param seconds - The seconds to show.
 * @returns The text, for example `0:30` or `12:05`.
 */
export function formatCounter(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / SECONDS_PER_MINUTE);
  const rest = whole % SECONDS_PER_MINUTE;
  return `${String(minutes)}:${String(rest).padStart(2, "0")}`;
}

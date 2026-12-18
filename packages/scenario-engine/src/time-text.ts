const MS_PER_SECOND = 1_000;
const SECONDS_PER_MINUTE = 60;
const SECOND_DIGITS = 2;

/**
 * Formats a duration as minutes and seconds (`2:00`, `0:05`, `75:30`).
 *
 * @param ms - A duration in milliseconds, not negative.
 * @returns The text, seconds rounded down.
 */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(Math.max(0, ms) / MS_PER_SECOND);
  const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const seconds = String(totalSeconds % SECONDS_PER_MINUTE).padStart(SECOND_DIGITS, "0");
  return `${String(minutes)}:${seconds}`;
}

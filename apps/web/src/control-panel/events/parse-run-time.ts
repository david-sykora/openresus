/** Milliseconds in one second. */
const MS_PER_SECOND = 1000;

/** Seconds in one minute. */
const SECONDS_PER_MINUTE = 60;

/** Seconds in one hour. */
const SECONDS_PER_HOUR = 3600;

// Literal patterns, no nested quantifiers: `m:ss` (minutes up to three digits) and `h:mm:ss`.
const MINUTES_SECONDS_PATTERN = /^(\d{1,3}):([0-5]\d)$/u;
const HOURS_MINUTES_SECONDS_PATTERN = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/u;

/**
 * Reads a run time the instructor typed: `m:ss` (`7:52`, `07:52`), or `h:mm:ss` from one hour, the
 * same shapes the run clock shows. Seconds and, in `h:mm:ss`, minutes are below 60.
 *
 * @param text - The typed text; surrounding spaces are ignored.
 * @returns The run time in milliseconds, or `undefined` when the text is not a run time.
 */
export function parseRunTime(text: string): number | undefined {
  const trimmed = text.trim();
  const short = MINUTES_SECONDS_PATTERN.exec(trimmed);
  if (short !== null) {
    const seconds = Number(short[1]) * SECONDS_PER_MINUTE + Number(short[2]);
    return seconds * MS_PER_SECOND;
  }
  const long = HOURS_MINUTES_SECONDS_PATTERN.exec(trimmed);
  if (long !== null) {
    const seconds =
      Number(long[1]) * SECONDS_PER_HOUR + Number(long[2]) * SECONDS_PER_MINUTE + Number(long[3]);
    return seconds * MS_PER_SECOND;
  }
  return undefined;
}

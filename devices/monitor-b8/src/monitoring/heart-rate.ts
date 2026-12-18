/** The first HR value appears this long after ECG 1 becomes valid (B8-ECG-022, OQ-1148). */
export const HR_FIRST_VALUE_MS = 5000;

/** With ECG 1 valid and no QRS for this long the value reads `0` (B8-ECG-023, OQ-1148). */
export const HR_NO_QRS_MS = 6000;

/** `AUTO` goes back to the ECG this long after ECG 1 is valid again (B8-ECG-024, OQ-1149). */
export const HR_AUTO_BACK_MS = 5000;

/** The HR is the mean of the last up to 8 R-R intervals (B8-ECG-021). */
export const HR_INTERVALS = 8;

/** The display range of the HR and of the PR in beats per minute (B8-ECG-021, B8-SPO-002). */
export const RATE_RANGE_PER_MIN = { min: 0, max: 300 } as const;

const MS_PER_MINUTE = 60_000;

/**
 * Adds a QRS to the beats the HR is made from: one more than the intervals that are used.
 *
 * @param beats - The times of the last QRS complexes in milliseconds, oldest first.
 * @param atMs - The time of the new QRS.
 * @returns The last 9 beats.
 */
export function withBeat(beats: readonly number[], atMs: number): readonly number[] {
  return [...beats, atMs].slice(-(HR_INTERVALS + 1));
}

/**
 * The heart rate from the QRS times (B8-ECG-021): `60000` divided by the mean of the last up to 8
 * R-R intervals in ms, rounded.
 *
 * @param beats - The times of the last QRS complexes in milliseconds, oldest first.
 * @returns The rate in beats per minute, or `undefined` while there is no interval yet.
 */
export function heartRateOf(beats: readonly number[]): number | undefined {
  const intervals = beats
    .slice(1)
    .map((at, index) => at - (beats.at(index) ?? at))
    .filter((interval) => interval > 0);
  if (intervals.length === 0) {
    return undefined;
  }
  const meanMs = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
  return Math.round(MS_PER_MINUTE / meanMs);
}

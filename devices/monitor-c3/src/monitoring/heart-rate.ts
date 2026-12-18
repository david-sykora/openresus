/** The first HR value appears this long after the upper lead becomes valid (C3-ECG-018, OQ-586). */
export const HR_FIRST_MS = 5000;

/** The HR shows the no-value bars after this long without a QRS: a rate below 18/min (C3-ECG-017). */
export const HR_NO_BEAT_MS = 3300;

/** The displayed range of the HR in beats per minute (C3-ECG-017). */
export const HR_RANGE_PER_MIN = { min: 18, max: 300 } as const;

/** The R-R intervals of the last 9 beats: 8 intervals (C3-ECG-017). */
const BEATS_KEPT = 9;

/** With all 8 intervals the longest and the shortest are dropped and 6 are averaged (C3-ECG-017). */
const INTERVALS_FOR_TRIMMING = 8;

const MS_PER_MINUTE = 60_000;

/**
 * Adds a QRS to the beats the HR is made from.
 *
 * @param beats - The times of the last QRS complexes in milliseconds, oldest first.
 * @param atMs - The time of the new QRS.
 * @returns The last 9 beats.
 */
export function withBeat(beats: readonly number[], atMs: number): readonly number[] {
  return [...beats, atMs].slice(-BEATS_KEPT);
}

function intervalsOf(beats: readonly number[]): readonly number[] {
  return beats
    .slice(1)
    .map((at, index) => at - (beats.at(index) ?? at))
    .filter((interval) => interval > 0);
}

/** The intervals the mean is taken over: the 6 between the extremes when there are 8 (OQ-586). */
function trimmed(intervals: readonly number[]): readonly number[] {
  if (intervals.length < INTERVALS_FOR_TRIMMING) {
    return intervals;
  }
  return intervals.toSorted((first, second) => first - second).slice(1, -1);
}

/**
 * The heart rate of the HR field: the arithmetic mean of 6 selected R-R intervals of the last 9
 * beats, where of the last 8 intervals the longest and the shortest are dropped. While fewer than 8
 * intervals exist, all of them are averaged (OQ-593). A rate outside 18 to 300 per minute has no
 * value (C3-ECG-017, EC19).
 *
 * @param beats - The times of the last QRS complexes in milliseconds, oldest first.
 * @returns The rate in beats per minute, or `undefined` for the no-value bars.
 */
export function heartRateOf(beats: readonly number[]): number | undefined {
  const used = trimmed(intervalsOf(beats));
  if (used.length === 0) {
    return undefined;
  }
  const meanMs = used.reduce((sum, interval) => sum + interval, 0) / used.length;
  const rate = Math.round(MS_PER_MINUTE / meanMs);
  return rate >= HR_RANGE_PER_MIN.min && rate <= HR_RANGE_PER_MIN.max ? rate : undefined;
}

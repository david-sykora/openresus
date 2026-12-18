/** `Adu` shows 15 to 300 bpm and `Ped` 15 to 350 bpm; outside it no value (D3-ECG-042). */
export const HR_MIN_BPM = 15;
export const HR_MAX_ADULT_BPM = 300;
export const HR_MAX_PEDIATRIC_BPM = 350;

/** No QRS for this long and the HR shows no value (D3-ECG-043, EC10). */
export const HR_NO_QRS_MS = 4000;

/** The HR of a relearn after a lead or source change shows no value for this long (D3-ECG-052). */
export const HR_HOLD_MS = 8000;

/** The R-R intervals of the long rule: the last three are each longer than this (D3-ECG-041). */
export const SLOW_INTERVAL_MS = 1200;

/** The QRS times the channel keeps: 12 intervals need 13 beats (D3-ECG-041). */
export const BEATS_KEPT = 13;

const MS_PER_MINUTE = 60_000;

/** The intervals between consecutive beats, oldest first. */
function intervalsOf(beats: readonly number[]): readonly number[] {
  return beats.slice(1).map((at, index) => at - (beats.at(index) ?? at));
}

/** The mean of numbers. */
function meanOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Adds a QRS to the beats the HR is made from.
 *
 * @param beats - The times of the last QRS complexes in milliseconds, oldest first.
 * @param atMs - The time of the new QRS.
 * @returns The last 13 beats.
 */
export function withBeat(beats: readonly number[], atMs: number): readonly number[] {
  return [...beats, atMs].slice(-BEATS_KEPT);
}

/**
 * The heart rate from the QRS times (D3-ECG-041): when the last three R-R intervals are each longer
 * than 1200 ms the rate is 60 000 divided by the mean of the last four intervals; otherwise the
 * longest and the shortest of the last twelve intervals are dropped and the rest averaged. With
 * fewer intervals than a rule needs, the ones available are used; nothing is dropped below three
 * intervals (OQ-2157). Rounded, not yet limited to the display range.
 *
 * @param beats - The times of the last QRS complexes in milliseconds, oldest first.
 * @returns The rate in beats per minute, or `undefined` while there is no interval.
 */
export function heartRateOf(beats: readonly number[]): number | undefined {
  const intervals = intervalsOf(beats).slice(-(BEATS_KEPT - 1));
  if (intervals.length === 0) {
    return undefined;
  }
  const lastThree = intervals.slice(-3);
  if (lastThree.length === 3 && lastThree.every((interval) => interval > SLOW_INTERVAL_MS)) {
    return Math.round(MS_PER_MINUTE / meanOf(intervals.slice(-4)));
  }
  const sorted = intervals.toSorted((first, second) => first - second);
  const used = sorted.length >= 3 ? sorted.slice(1, -1) : sorted;
  return Math.round(MS_PER_MINUTE / meanOf(used));
}

/**
 * Limits a rate to the display range of the category (D3-ECG-042).
 *
 * @param bpm - The rate, or `undefined`.
 * @param pediatric - The category in force is `Ped`.
 * @returns The rate, or `undefined` outside 15 to 300 (`Adu`) or 15 to 350 (`Ped`).
 */
export function displayedRateOf(bpm: number | undefined, pediatric: boolean): number | undefined {
  const max = pediatric ? HR_MAX_PEDIATRIC_BPM : HR_MAX_ADULT_BPM;
  return bpm !== undefined && bpm >= HR_MIN_BPM && bpm <= max ? bpm : undefined;
}

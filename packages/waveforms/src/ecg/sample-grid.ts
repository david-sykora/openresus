/** Sample rate of the ECG in hertz. */
export const ECG_SAMPLE_RATE_HZ = 250;

/** Milliseconds in a second. */
export const MS_PER_SECOND = 1000;

/**
 * A run of equally spaced sample times: sample `i` lies at
 * `startMs + i * stepMs`. Every signal is a function of absolute session time,
 * so any grid gives the values the same signal has at those times.
 */
export interface SampleGrid {
  /** Session time of the first sample in milliseconds. */
  readonly startMs: number;
  /** Distance of two samples in milliseconds. */
  readonly stepMs: number;
  /** Number of samples. */
  readonly count: number;
}

/**
 * Creates the grid of a window.
 *
 * @param startMs - Session time of the first sample in milliseconds.
 * @param count - Number of samples.
 * @param sampleRateHz - Samples per second.
 * @returns The grid.
 */
export function createSampleGrid(startMs: number, count: number, sampleRateHz: number): SampleGrid {
  return { startMs, stepMs: MS_PER_SECOND / sampleRateHz, count };
}

/**
 * Session time of a sample.
 *
 * @param grid - The grid.
 * @param index - Sample index.
 * @returns The time in milliseconds.
 */
export function timeOfSample(grid: SampleGrid, index: number): number {
  return grid.startMs + index * grid.stepMs;
}

/**
 * Session time of the end of the window (the first time after the last sample's slot).
 *
 * @param grid - The grid.
 * @returns The time in milliseconds.
 */
export function endOfGrid(grid: SampleGrid): number {
  return grid.startMs + grid.count * grid.stepMs;
}

/**
 * Range of sample indices whose time lies in `[fromMs, toMs]`.
 *
 * @param grid - The grid.
 * @param fromMs - Start of the time range in milliseconds.
 * @param toMs - End of the time range in milliseconds.
 * @returns The first index and the index after the last (empty when `first >= end`).
 */
export function sampleRange(grid: SampleGrid, fromMs: number, toMs: number): SampleRange {
  const first = Math.max(0, Math.ceil((fromMs - grid.startMs) / grid.stepMs));
  const last = Math.min(grid.count - 1, Math.floor((toMs - grid.startMs) / grid.stepMs));
  return { first, end: last + 1 };
}

/** Half-open range of sample indices. */
export interface SampleRange {
  /** First index in the range. */
  readonly first: number;
  /** Index after the last one; the range is empty when `end <= first`. */
  readonly end: number;
}

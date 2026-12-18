/**
 * Access to the samples of one lead around a beat, the base of the measurements of
 * `beat-measures.test-support.ts` (`docs/architecture/twelve-lead.md` section 1).
 */

/** Length of the PR segment that gives the baseline, in milliseconds. */
export const BASELINE_WINDOW_MS = 20;

/** A list of voltages: an array or a typed array. */
export interface SampleList {
  /** Number of samples. */
  readonly length: number;
  /** The sample at an index, or `undefined` outside the list. */
  at(index: number): number | undefined;
}

/** Samples of one lead on a regular grid. */
export interface LeadSignal {
  /** Voltages in millivolts. */
  readonly samples: SampleList;
  /** Session time of the first sample in milliseconds. */
  readonly startMs: number;
  /** Samples per second. */
  readonly sampleRateHz: number;
}

/** Where a beat lies: the QRS onset and the QRS duration of its schedule event. */
export interface BeatTiming {
  /** Session time of the QRS onset in milliseconds. */
  readonly onsetMs: number;
  /** QRS duration in milliseconds; the J point is `onsetMs + qrsMs`. */
  readonly qrsMs: number;
}

/**
 * Session time of a sample.
 *
 * @param signal - The lead.
 * @param index - Index of the sample.
 * @returns The time in milliseconds.
 */
export function timeOfSample(signal: LeadSignal, index: number): number {
  return signal.startMs + (index * 1000) / signal.sampleRateHz;
}

/**
 * The sample at an index.
 *
 * @param signal - The lead.
 * @param index - Index of the sample.
 * @returns The voltage in millivolts; `NaN` outside the samples.
 */
export function sampleAt(signal: LeadSignal, index: number): number {
  return signal.samples.at(index) ?? Number.NaN;
}

/**
 * The voltage at a time, linearly interpolated between the two neighbouring samples.
 *
 * @param signal - The lead.
 * @param timeMs - Session time in milliseconds.
 * @returns The voltage in millivolts.
 * @throws {RangeError} When the time lies outside the samples.
 */
export function valueAtMs(signal: LeadSignal, timeMs: number): number {
  const position = ((timeMs - signal.startMs) * signal.sampleRateHz) / 1000;
  const last = signal.samples.length - 1;
  if (position < 0 || position > last) {
    throw new RangeError(`Time ${String(timeMs)} ms lies outside the samples`);
  }
  const lower = Math.floor(position);
  const share = position - lower;
  return (
    sampleAt(signal, lower) * (1 - share) + sampleAt(signal, Math.min(last, lower + 1)) * share
  );
}

/**
 * The indices of the samples whose time lies in a closed time range.
 *
 * @param signal - The lead.
 * @param fromMs - Start of the range in milliseconds.
 * @param toMs - End of the range in milliseconds.
 * @returns The indices in order.
 */
export function indicesBetween(
  signal: LeadSignal,
  fromMs: number,
  toMs: number,
): readonly number[] {
  const epsilon = 1e-9;
  // Only the neighbourhood of the range is tested: a long record is not scanned for every beat.
  const first = Math.max(
    0,
    Math.floor(((fromMs - signal.startMs) * signal.sampleRateHz) / 1000) - 1,
  );
  const last = Math.min(
    signal.samples.length - 1,
    Math.ceil(((toMs - signal.startMs) * signal.sampleRateHz) / 1000) + 1,
  );
  return Array.from(
    { length: Math.max(0, last - first + 1) },
    (_, offset) => first + offset,
  ).filter((index) => {
    const timeMs = timeOfSample(signal, index);
    return timeMs >= fromMs - epsilon && timeMs <= toMs + epsilon;
  });
}

/**
 * The baseline: the mean of the samples in the 20 ms before the QRS onset (the PR segment).
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @returns The baseline in millivolts.
 * @throws {RangeError} When no sample lies in the window.
 */
export function baselineMv(signal: LeadSignal, beat: BeatTiming): number {
  const indices = indicesBetween(signal, beat.onsetMs - BASELINE_WINDOW_MS, beat.onsetMs).filter(
    (index) => timeOfSample(signal, index) < beat.onsetMs,
  );
  if (indices.length === 0) {
    throw new RangeError("No sample lies in the 20 ms before the QRS onset");
  }
  return indices.reduce((sum, index) => sum + sampleAt(signal, index), 0) / indices.length;
}

/**
 * The J point.
 *
 * @param beat - The beat.
 * @returns The QRS onset plus the QRS duration, in milliseconds.
 */
export function jPointMs(beat: BeatTiming): number {
  return beat.onsetMs + beat.qrsMs;
}

/**
 * The values of the samples in a time range minus the baseline.
 *
 * @param signal - The lead.
 * @param beat - The beat that gives the baseline.
 * @param fromMs - Start of the range in milliseconds.
 * @param toMs - End of the range in milliseconds.
 * @returns The times and the values relative to the baseline.
 */
export function relativeSamples(
  signal: LeadSignal,
  beat: BeatTiming,
  fromMs: number,
  toMs: number,
): RelativeSamples {
  const baseline = baselineMv(signal, beat);
  const indices = indicesBetween(signal, fromMs, toMs);
  return {
    timesMs: indices.map((index) => timeOfSample(signal, index)),
    values: indices.map((index) => sampleAt(signal, index) - baseline),
  };
}

/** Samples of a time range relative to the baseline. */
export interface RelativeSamples {
  /** Session times of the samples in milliseconds. */
  readonly timesMs: readonly number[];
  /** Voltages minus the baseline in millivolts. */
  readonly values: readonly number[];
}

import { T_WINDOW_START_MS, jPointMs } from "./beat-measures.test-support.js";
import { relativeSamples } from "./lead-signal.test-support.js";

import type { QrsSpan } from "./beat-measures.test-support.js";
import type { BeatTiming, LeadSignal } from "./lead-signal.test-support.js";

/**
 * Shapes of single waves that the preset tests need beyond the measures of `beat-measures.test-support.ts`:
 * the duration of the R wave and the order of the two peaks of a biphasic T wave.
 */

/** The extremes of the T wave window with the times they occur. */
export interface TWaveShape {
  /** Highest value above the baseline in millivolts (0 when the window never rises above it). */
  readonly positiveMv: number;
  /** Session time of the highest value in milliseconds. */
  readonly positiveAtMs: number;
  /** Lowest value below the baseline in millivolts (0 when the window never falls below it). */
  readonly negativeMv: number;
  /** Session time of the lowest value in milliseconds. */
  readonly negativeAtMs: number;
  /** Lowest value from the highest value to the T end (inclusive) in millivolts (at most 0): the terminal part of the T wave. */
  readonly afterPeakMv: number;
}

/**
 * The extremes of the T wave window (from 80 ms after J to the T end) and when they occur.
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @param tEndMs - Session time of the T end in milliseconds.
 * @returns The extremes and their times.
 */
export function tWaveShapeOf(signal: LeadSignal, beat: BeatTiming, tEndMs: number): TWaveShape {
  const { timesMs, values } = relativeSamples(
    signal,
    beat,
    jPointMs(beat) + T_WINDOW_START_MS,
    tEndMs,
  );
  const highest = values.reduce(
    (best, value, index) => (value > (values.at(best) ?? 0) ? index : best),
    0,
  );
  const lowest = values.reduce(
    (best, value, index) => (value < (values.at(best) ?? 0) ? index : best),
    0,
  );
  const positiveMv = Math.max(0, values.at(highest) ?? 0);
  const negativeMv = Math.min(0, values.at(lowest) ?? 0);
  return {
    positiveMv,
    positiveAtMs: timesMs.at(highest) ?? 0,
    negativeMv,
    negativeAtMs: timesMs.at(lowest) ?? 0,
    afterPeakMv: Math.min(0, ...values.slice(highest)),
  };
}

/**
 * Whether the T wave is biphasic with a terminal inversion: a positive part, then a negative part.
 *
 * @param shape - The extremes of the T wave.
 * @param minMv - Smallest height of each part in millivolts.
 * @returns `true` when both parts reach the height and the positive one comes first.
 */
export function isTerminalInversion(shape: TWaveShape, minMv: number): boolean {
  return (
    shape.positiveMv >= minMv &&
    shape.negativeMv <= -minMv &&
    shape.positiveAtMs < shape.negativeAtMs
  );
}

/**
 * The first and last index of the run of samples above the baseline that contains a sample.
 *
 * @param values - The samples relative to the baseline.
 * @param index - An index inside the run.
 * @returns The two indices.
 */
function runAround(values: readonly number[], index: number): readonly [number, number] {
  let first = index;
  while (first > 0 && (values.at(first - 1) ?? 0) > 0) {
    first -= 1;
  }
  let last = index;
  while ((values.at(last + 1) ?? 0) > 0) {
    last += 1;
  }
  return [first, last];
}

/**
 * The duration of the R wave: from the first sample above the baseline around its highest point to
 * the first sample that is not above it (or to the end of the QRS span, when the wave runs into it).
 *
 * @param span - The QRS from the onset to 8 ms before J.
 * @returns The duration in milliseconds; 0 when the QRS never rises above the baseline.
 */
export function rWaveDurationMs(span: QrsSpan): number {
  const { timesMs, values } = span;
  const peak = values.reduce(
    (best, value, index) => (value > (values.at(best) ?? 0) ? index : best),
    0,
  );
  if ((values.at(peak) ?? 0) <= 0) {
    return 0;
  }
  const [first, last] = runAround(values, peak);
  const endMs = timesMs.at(last + 1) ?? timesMs.at(last) ?? 0;
  return endMs - (timesMs.at(first) ?? 0);
}

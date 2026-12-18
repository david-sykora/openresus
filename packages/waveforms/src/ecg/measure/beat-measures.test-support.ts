import { CHEST_LEADS } from "../ecg-lead.js";
import { baselineMv, jPointMs, relativeSamples, valueAtMs } from "./lead-signal.test-support.js";

import type { ChestLead } from "../ecg-lead.js";
import type { BeatTiming, LeadSignal, RelativeSamples } from "./lead-signal.test-support.js";

/**
 * Measurements of a sampled beat, as defined in `docs/architecture/twelve-lead.md` section 1.
 * They are pure functions over the samples of one lead and the timing of one beat; the tests
 * of the normal beat, the bundle-branch blocks, the pathology and the preset data share them.
 */
export { BASELINE_WINDOW_MS, baselineMv, jPointMs, valueAtMs } from "./lead-signal.test-support.js";
export type { BeatTiming, LeadSignal, SampleList } from "./lead-signal.test-support.js";
export { VISIBLE_QRS_SHARE, visibleQrs } from "./visible-qrs.test-support.js";
export type { VisibleQrs } from "./visible-qrs.test-support.js";

/** First sample after the J point that belongs to the T wave window, in milliseconds after J. */
export const T_WINDOW_START_MS = 80;

/** Length of the window in which the P wave is measured, in milliseconds after its onset. */
export const P_WINDOW_MS = 100;

/**
 * The last milliseconds before the J point that do not belong to the deflections of the QRS: the
 * ST segment starts to rise there (the J upstroke), so R, S and Q are read from the QRS onset to
 * 8 ms before J.
 */
export const J_UPSTROKE_MS = 8;

/** Smallest deflection that counts as a deflection in millivolts (0.1 mm): below it a lead has no R or Q wave. */
export const DEFLECTION_THRESHOLD_MV = 0.01;

/** The QRS from its onset to 8 ms before the J point ({@link J_UPSTROKE_MS}), relative to the baseline. */
export type QrsSpan = RelativeSamples;

/** The initial negative deflection of the QRS. */
export interface QWave {
  /** Depth below the baseline in millivolts (positive). */
  readonly depthMv: number;
  /** Time from the QRS onset to the first return to the baseline, in milliseconds. */
  readonly durationMs: number;
}

/** The terminal negative deflection of the QRS. */
export interface SWave {
  /** Lowest value after the first R wave in millivolts (at most 0). */
  readonly depthMv: number;
  /** Time from the last crossing of the baseline before the lowest value to the first one after it, in milliseconds. */
  readonly durationMs: number;
}

/** The signed extremes of the T wave window. */
export interface TPeaks {
  /** Highest value above the baseline (0 when the window never rises above it). */
  readonly positiveMv: number;
  /** Lowest value below the baseline (0 when the window never falls below it). */
  readonly negativeMv: number;
  /** The extreme with the larger magnitude, signed. */
  readonly peakMv: number;
}

/** The signed extremes of the P wave window and when they occur. */
export interface PPeaks {
  /** Highest value above the baseline (0 when the window never rises above it). */
  readonly positiveMv: number;
  /** Session time of the highest value in milliseconds. */
  readonly positiveAtMs: number;
  /** Lowest value below the baseline (0 when the window never falls below it). */
  readonly negativeMv: number;
  /** Session time of the lowest value in milliseconds. */
  readonly negativeAtMs: number;
}

/** A local extreme of a list of values. */
export interface LocalExtreme {
  /** Index in the list. */
  readonly index: number;
  /** The value. */
  readonly value: number;
  /** Whether it is a maximum or a minimum. */
  readonly kind: "max" | "min";
}

/** All measurements of one lead of one beat. */
export interface LeadMeasures {
  /** Highest positive deflection of the QRS (0 for a QS complex). */
  readonly rMv: number;
  /** Lowest value of the QRS after the first R wave, or of the whole QRS for a QS complex (at most 0). */
  readonly sMv: number;
  /** Duration of the S wave in milliseconds (0 when there is none). */
  readonly sDurationMs: number;
  /** The initial negative deflection, or `undefined` when the QRS starts upwards. */
  readonly q: QWave | undefined;
  /** Whether the QRS has no positive deflection above the threshold. */
  readonly isQs: boolean;
  /** ST level at the J point minus the baseline in millivolts. */
  readonly stJMv: number;
  /** ST level 60 ms after J. */
  readonly st60Mv: number;
  /** ST level 80 ms after J. */
  readonly st80Mv: number;
  /** The extremes of the T wave. */
  readonly t: TPeaks;
}

/**
 * The ST level: the signal minus the baseline at the J point plus an offset.
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @param offsetMs - 0 for ST at J, 60 for ST60, 80 for ST80.
 * @returns The level in millivolts.
 */
export function stLevelMv(signal: LeadSignal, beat: BeatTiming, offsetMs: number): number {
  return valueAtMs(signal, jPointMs(beat) + offsetMs) - baselineMv(signal, beat);
}

/**
 * The samples from the QRS onset to 8 ms before the J point, minus the baseline: the part of the
 * QRS in which R, S and Q are read.
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @returns Times and values.
 */
export function qrsSpanOf(signal: LeadSignal, beat: BeatTiming): QrsSpan {
  return relativeSamples(signal, beat, beat.onsetMs, jPointMs(beat) - J_UPSTROKE_MS);
}

/**
 * The signed extremes of the T wave window, from 80 ms after J to the T end.
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @param tEndMs - Session time of the T end in milliseconds.
 * @returns The extremes.
 */
export function tPeaksOf(signal: LeadSignal, beat: BeatTiming, tEndMs: number): TPeaks {
  const { values } = relativeSamples(signal, beat, jPointMs(beat) + T_WINDOW_START_MS, tEndMs);
  const positiveMv = Math.max(0, ...values);
  const negativeMv = Math.min(0, ...values);
  return { positiveMv, negativeMv, peakMv: positiveMv >= -negativeMv ? positiveMv : negativeMv };
}

function indexOfMax(values: readonly number[]): number {
  return values.reduce(
    (best, value, index) => (value > (values.at(best) ?? -Infinity) ? index : best),
    0,
  );
}

/**
 * The index of the lowest value between two indices (the first one when several are equal).
 *
 * @param values - The values.
 * @param from - First index to look at.
 * @param to - Last index to look at.
 * @returns The index.
 */
export function indexOfMin(values: readonly number[], from: number, to: number): number {
  let best = from;
  for (let index = from; index <= to; index += 1) {
    if ((values.at(index) ?? Infinity) < (values.at(best) ?? Infinity)) {
      best = index;
    }
  }
  return best;
}

function firstAtOrAbove(values: readonly number[], from: number, to: number): number | undefined {
  for (let index = from; index <= to; index += 1) {
    if ((values.at(index) ?? -Infinity) >= 0) {
      return index;
    }
  }
  return undefined;
}

function lastAtOrAbove(values: readonly number[], from: number): number {
  for (let index = from; index >= 0; index -= 1) {
    if ((values.at(index) ?? -Infinity) >= 0) {
      return index;
    }
  }
  return 0;
}

/**
 * The signed extremes of the P wave, in the 100 ms after its onset, and when they occur. A
 * biphasic P wave has a positive peak before a negative one.
 *
 * @param signal - The lead.
 * @param beat - The beat (the baseline is taken before its QRS).
 * @param pWaveAtMs - Session time of the P wave onset in milliseconds.
 * @returns The extremes.
 */
export function pWavePeaksOf(signal: LeadSignal, beat: BeatTiming, pWaveAtMs: number): PPeaks {
  const { timesMs, values } = relativeSamples(signal, beat, pWaveAtMs, pWaveAtMs + P_WINDOW_MS);
  return {
    positiveMv: Math.max(0, ...values),
    positiveAtMs: timesMs.at(indexOfMax(values)) ?? pWaveAtMs,
    negativeMv: Math.min(0, ...values),
    negativeAtMs: timesMs.at(indexOfMin(values, 0, values.length - 1)) ?? pWaveAtMs,
  };
}

/**
 * Whether the QRS has no positive deflection above 0.1 mm.
 *
 * @param span - The QRS.
 * @returns `true` for a QS complex.
 */
export function isQsComplex(span: QrsSpan): boolean {
  return Math.max(...span.values) < DEFLECTION_THRESHOLD_MV;
}

/**
 * The index of the first R wave: the first local maximum of at least 0.1 mm (a plateau counts
 * at its first sample; the first and the last sample of the span count as maxima when they are
 * higher than their only neighbour, so a QRS that starts or ends on its peak has one).
 *
 * @param span - The QRS.
 * @returns The index, or `undefined` when there is no positive deflection (a QS complex).
 */
export function firstRPeakIndex(span: QrsSpan): number | undefined {
  const { values } = span;
  for (let index = 0; index < values.length; index += 1) {
    const value = values.at(index) ?? -Infinity;
    // `at(-1)` would wrap to the last sample, so the sample before the first one is explicit.
    const before = index === 0 ? -Infinity : (values.at(index - 1) ?? -Infinity);
    const after = values.at(index + 1) ?? -Infinity;
    if (value >= DEFLECTION_THRESHOLD_MV && value > before && value >= after) {
      return index;
    }
  }
  // Any span with a sample of at least 0.1 mm has such a maximum, so none means a QS complex.
  return undefined;
}

/**
 * The Q wave: the initial negative deflection, from the QRS onset to the first return to the
 * baseline. There is a Q only when the first deflection of at least 0.1 mm is negative (a
 * complex that starts with an r has none, whatever follows); it is read up to the first R wave.
 * A QS complex has the whole negative part as its Q.
 *
 * @param span - The QRS.
 * @returns The Q wave, or `undefined` when the QRS starts upwards.
 */
export function qWaveOf(span: QrsSpan): QWave | undefined {
  const first = span.values.find((value) => Math.abs(value) >= DEFLECTION_THRESHOLD_MV);
  if (first === undefined || first > 0) {
    return undefined;
  }
  const end = firstRPeakIndex(span) ?? span.values.length - 1;
  const lowest = indexOfMin(span.values, 0, end);
  const depthMv = -(span.values.at(lowest) ?? 0);
  const back = firstAtOrAbove(span.values, lowest, end) ?? end;
  return { depthMv, durationMs: (span.timesMs.at(back) ?? 0) - (span.timesMs.at(0) ?? 0) };
}

/**
 * The S wave: the lowest value after the first R wave (of the whole QRS for a QS complex), so the
 * s of an rsR' complex counts, and its duration from the last crossing of the baseline before it
 * to the first one after it (or the end of the QRS).
 *
 * @param span - The QRS.
 * @returns The depth (at most 0) and the duration.
 */
export function sWaveOf(span: QrsSpan): SWave {
  const last = span.values.length - 1;
  const lowest = indexOfMin(span.values, firstRPeakIndex(span) ?? 0, last);
  const depthMv = Math.min(0, span.values.at(lowest) ?? 0);
  if (depthMv === 0) {
    return { depthMv, durationMs: 0 };
  }
  const start = lastAtOrAbove(span.values, lowest);
  const end = firstAtOrAbove(span.values, lowest, last) ?? last;
  return { depthMv, durationMs: (span.timesMs.at(end) ?? 0) - (span.timesMs.at(start) ?? 0) };
}

/**
 * All measurements of one lead of one beat.
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @param tEndMs - Session time of the T end in milliseconds.
 * @returns The measurements.
 */
export function measureLead(signal: LeadSignal, beat: BeatTiming, tEndMs: number): LeadMeasures {
  const span = qrsSpanOf(signal, beat);
  const s = sWaveOf(span);
  return {
    rMv: Math.max(0, ...span.values),
    sMv: s.depthMv,
    sDurationMs: s.durationMs,
    q: qWaveOf(span),
    isQs: isQsComplex(span),
    stJMv: stLevelMv(signal, beat, 0),
    st60Mv: stLevelMv(signal, beat, 60),
    st80Mv: stLevelMv(signal, beat, 80),
    t: tPeaksOf(signal, beat, tEndMs),
  };
}

/**
 * The peak-to-peak size of the QRS (highest minus lowest sample from the onset to 8 ms before J).
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @returns The size in millivolts.
 */
export function qrsPeakToPeakMv(signal: LeadSignal, beat: BeatTiming): number {
  const { values } = qrsSpanOf(signal, beat);
  return Math.max(...values) - Math.min(...values);
}

/**
 * The transition: the first chest lead with R at least as large as the magnitude of S.
 *
 * @param measures - R and S of every chest lead.
 * @returns The lead, or `undefined` when no chest lead qualifies.
 */
export function transitionLead(
  measures: Readonly<Record<ChestLead, Pick<LeadMeasures, "rMv" | "sMv">>>,
): ChestLead | undefined {
  return CHEST_LEADS.find((lead) => {
    // A destructured computed key is a typed lookup of the six chest leads, not an index into unknown data.
    const {
      [lead]: { rMv, sMv },
    } = measures;
    return rMv >= Math.abs(sMv);
  });
}

/**
 * The local maxima and minima of a list of values (a plateau counts at its first sample).
 *
 * @param values - The values.
 * @returns The extremes in order.
 */
export function localExtrema(values: readonly number[]): readonly LocalExtreme[] {
  const found: LocalExtreme[] = [];
  for (let index = 1; index < values.length - 1; index += 1) {
    const before = values.at(index - 1) ?? Number.NaN;
    const value = values.at(index) ?? Number.NaN;
    const after = values.at(index + 1) ?? Number.NaN;
    if (value > before && value >= after) {
      found.push({ index, value, kind: "max" });
    } else if (value < before && value <= after) {
      found.push({ index, value, kind: "min" });
    }
  }
  return found;
}

import { planPacingForWindow } from "./pacing-window.js";
import { PACED_QRS_MS, isSuppressed } from "./pacing.js";

import type { PacingOverlay } from "./ecg-overlays.js";
import type { PacingPlan, TimeWindow } from "./pacing.js";

/**
 * Sensing on channel 1 (OQ-330): which QRS complexes a device that
 * has an ECG source on channel 1 senses. It follows the drawn ECG: the pacing plan is the one
 * `sampleEcg` draws from (`planPacingForWindow`), so a captured paced complex is sensed and an
 * intrinsic beat that capture suppresses in the drawing is not. Every QRS counts; there is no
 * amplitude threshold and no dependence on the ECG size.
 */

/** A QRS complex of the intrinsic rhythm. */
export interface IntrinsicQrs {
  /** Session time of the onset of the QRS complex in milliseconds. */
  readonly atMs: number;
  /** Duration of the QRS complex in milliseconds; a beat with 0 has no QRS and is not sensed. */
  readonly qrsMs: number;
}

/** A QRS complex as the device senses it on channel 1. */
export interface SensedQrs {
  /** Session time of the onset of the QRS complex in milliseconds. */
  readonly atMs: number;
  /** Duration of the QRS complex in milliseconds. */
  readonly qrsMs: number;
  /** The complex is a paced complex of a capturing pulse, not a beat of the intrinsic rhythm. */
  readonly paced: boolean;
}

/**
 * The beats of the intrinsic rhythm in a period.
 *
 * @param fromMs - Start of the period in milliseconds.
 * @param toMs - End of the period in milliseconds (exclusive).
 * @returns The beats with `fromMs <= atMs < toMs` in ascending order of time; beats without a QRS may be included.
 */
export type IntrinsicBeatsBetween = (fromMs: number, toMs: number) => readonly IntrinsicQrs[];

/** What {@link sensedQrsBetween} needs to know. */
export interface SensingRequest {
  /** Start of the period in milliseconds. */
  readonly fromMs: number;
  /** End of the period in milliseconds (exclusive). */
  readonly toMs: number;
  /** The pacing overlay the drawing uses; `undefined` without pacing. */
  readonly pacing: PacingOverlay | undefined;
  /** The beats of the intrinsic rhythm; they must be available for the time the pacing plan reaches into. */
  readonly beatsBetween: IntrinsicBeatsBetween;
}

function withQrs(beats: readonly IntrinsicQrs[]): readonly IntrinsicQrs[] {
  return beats.filter((beat) => beat.qrsMs > 0);
}

function byTimeThenPaced(first: SensedQrs, second: SensedQrs): number {
  return first.atMs !== second.atMs
    ? first.atMs - second.atMs
    : Number(first.paced) - Number(second.paced);
}

/**
 * The QRS complexes sensed from a pacing plan: the intrinsic beats whose ventricular part the
 * plan does not suppress, and the paced complexes of the capturing pulses.
 *
 * @param plan - The pacing plan the drawing uses.
 * @param intrinsic - The beats of the intrinsic rhythm in the period.
 * @param window - The period: `fromMs <= atMs < toMs`.
 * @returns The sensed complexes in order of time; at the same time the intrinsic one comes first.
 */
export function sensedFromPlan(
  plan: PacingPlan,
  intrinsic: readonly IntrinsicQrs[],
  window: TimeWindow,
): readonly SensedQrs[] {
  const natural = withQrs(intrinsic)
    .filter((beat) => !isSuppressed(plan.suppressed, beat.atMs))
    .map((beat): SensedQrs => ({ atMs: beat.atMs, qrsMs: beat.qrsMs, paced: false }));
  const paced = plan.complexes
    .filter((complex) => complex.atMs >= window.fromMs && complex.atMs < window.toMs)
    .map((complex): SensedQrs => ({ atMs: complex.atMs, qrsMs: PACED_QRS_MS, paced: true }));
  return [...natural, ...paced].toSorted(byTimeThenPaced);
}

/**
 * The QRS complexes sensed on channel 1 in a period, a pure function of the intrinsic rhythm and
 * the pacing overlay. Without pacing every beat with a QRS is sensed.
 *
 * @param request - The period, the pacing overlay and the beats of the intrinsic rhythm.
 * @returns The sensed complexes in order of time.
 */
export function sensedQrsBetween(request: SensingRequest): readonly SensedQrs[] {
  const window: TimeWindow = { fromMs: request.fromMs, toMs: request.toMs };
  const intrinsic = withQrs(request.beatsBetween(window.fromMs, window.toMs));
  if (request.pacing === undefined) {
    return intrinsic.map((beat): SensedQrs => ({ ...beat, paced: false }));
  }
  const plan = planPacingForWindow(request.pacing, window, (fromMs, toMs) =>
    withQrs(request.beatsBetween(fromMs, toMs)).map((beat) => beat.atMs),
  );
  return sensedFromPlan(plan, intrinsic, window);
}

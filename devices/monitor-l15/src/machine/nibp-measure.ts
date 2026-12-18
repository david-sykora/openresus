import type { PatientSnapshot } from "@openresus/protocol";

import {
  NIBP_CUFF_STEP_MS,
  NIBP_DEFLATE_BELOW_DIASTOLIC_MMHG,
  NIBP_INFLATE_MS,
  NIBP_TARGET_ABOVE_SYSTOLIC_MMHG,
} from "./constants.js";

import type { NibpContext, NibpMeasure, NibpResult } from "./nibp-context.js";

/** Divisor of the pulse pressure in the MAP formula (L15-SCR-036). */
const MAP_DIVISOR = 3;

/**
 * The mean arterial pressure of a NIBP reading (L15-SCR-036).
 *
 * @param systolic - Systolic pressure in mmHg.
 * @param diastolic - Diastolic pressure in mmHg.
 * @returns diastolic + (systolic - diastolic) / 3, rounded.
 */
export function meanPressure(systolic: number, diastolic: number): number {
  return Math.round(diastolic + (systolic - diastolic) / MAP_DIVISOR);
}

/**
 * The pressure the cuff inflates to (L15-NBP-003): the initial pressure of the setup or the menu
 * until a reading succeeded since power on, then the last systolic pressure plus 30 mmHg.
 *
 * @param nibp - The context of the nibp region.
 * @returns The target in mmHg.
 */
export function targetPressureOf(nibp: NibpContext): number {
  return nibp.lastSystolic === undefined
    ? nibp.initialPressureMmHg
    : nibp.lastSystolic + NIBP_TARGET_ABOVE_SYSTOLIC_MMHG;
}

/**
 * The pressure the cuff deflates to by the end of a measurement (OQ-331): 20 mmHg below the
 * diastolic pressure of the patient at the start, not below 0.
 *
 * @param patient - The patient at the start of the measurement; `undefined` before the first snapshot.
 * @returns The pressure in mmHg; 0 when the diastolic pressure is `null` or unknown.
 */
export function deflationEndOf(patient: PatientSnapshot | undefined): number {
  const diastolic = patient?.vitals.diastolic ?? null;
  return diastolic === null ? 0 : Math.max(0, diastolic - NIBP_DEFLATE_BELOW_DIASTOLIC_MMHG);
}

/**
 * The live cuff number of a running measurement (L15-NBP-002, OQ-331): linear from 0 to the target
 * in 8 s, then linear to the end pressure over the rest of the duration, rounded, and held for
 * 250 ms from the start so that it changes four times per second.
 *
 * @param measure - The running measurement.
 * @param nowMs - Clock time in milliseconds.
 * @returns The number in mmHg, never negative.
 */
export function cuffPressureAt(measure: NibpMeasure, nowMs: number): number {
  const elapsed = Math.min(Math.max(0, nowMs - measure.startedAtMs), measure.durationMs);
  const held = Math.floor(elapsed / NIBP_CUFF_STEP_MS) * NIBP_CUFF_STEP_MS;
  if (held <= NIBP_INFLATE_MS) {
    return Math.round((measure.targetMmHg * held) / NIBP_INFLATE_MS);
  }
  const share = (held - NIBP_INFLATE_MS) / (measure.durationMs - NIBP_INFLATE_MS);
  return Math.round(measure.targetMmHg + (measure.endMmHg - measure.targetMmHg) * share);
}

/** A reading with a value (NB07). */
export interface ReadingValue {
  readonly kind: "value";
  readonly result: NibpResult;
}

/** A reading without a value: a `null` pressure (NB16). */
export interface ReadingNone {
  readonly kind: "none";
}

/** What the end of a measurement reads from the patient (NB07, NB16). */
export type Reading = ReadingValue | ReadingNone;

/**
 * The reading at the end of a measurement: the systolic and diastolic pressure of the patient
 * snapshot, rounded as displayed, with the MAP of those numbers (L15-NBP-008). A `null` pressure
 * (a pulseless patient) gives no value (OQ-332); a pressure outside the measurable range is shown
 * as measured (OQ-021).
 *
 * @param patient - The patient now; `undefined` before the first snapshot.
 * @returns The result, or `none`.
 */
export function readingOf(patient: PatientSnapshot | undefined): Reading {
  const systolic = patient?.vitals.systolic ?? null;
  const diastolic = patient?.vitals.diastolic ?? null;
  if (systolic === null || diastolic === null) {
    return { kind: "none" };
  }
  const shownSystolic = Math.round(systolic);
  const shownDiastolic = Math.round(diastolic);
  return {
    kind: "value",
    result: {
      systolic: shownSystolic,
      diastolic: shownDiastolic,
      mean: meanPressure(shownSystolic, shownDiastolic),
    },
  };
}

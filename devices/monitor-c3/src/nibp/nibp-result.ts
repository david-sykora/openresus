import type { PatientSnapshot } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { INITIAL_PRESSURE_RANGES, INITIAL_PRESSURE_STEP_MMHG } from "./nibp-model.js";

import type { NibpPatientMode, NibpResult, NibpStars } from "./nibp-model.js";

/** Systolic pressure plus this many mmHg is the next initial pressure (C3-NBP-013, OQ-617). */
export const ADAPTATION_OFFSET_MMHG = 30;

/**
 * The mean arterial pressure shown for a result: round(dia + (sys - dia) / 3) (C3-NBP-010,
 * OQ-622).
 *
 * @param systolic - The displayed systolic pressure.
 * @param diastolic - The displayed diastolic pressure.
 * @returns The MAP in mmHg.
 */
export function meanOf(systolic: number, diastolic: number): number {
  return Math.round(diastolic + (systolic - diastolic) / 3);
}

/**
 * The quality stars of a result: three when the patient has neither motion nor ECG noise at the
 * moment of the result, two otherwise (C3-NBP-020, OQ-621).
 *
 * @param patient - The patient at the moment of the result.
 * @returns The filled stars.
 */
export function starsOf(patient: PatientSnapshot): NibpStars {
  return patient.flags.motion || patient.flags.ecgNoise ? 2 : 3;
}

/**
 * The initial pressure after a result: systolic + 30 mmHg rounded to the nearest 10 and limited
 * to the range of the mode (C3-NBP-013, OQ-617).
 *
 * @param systolic - The displayed systolic pressure.
 * @param mode - The patient mode.
 * @returns The next initial pressure in mmHg.
 */
export function adaptedPressure(systolic: number, mode: NibpPatientMode): number {
  const step = INITIAL_PRESSURE_STEP_MMHG;
  const rounded = Math.round((systolic + ADAPTATION_OFFSET_MMHG) / step) * step;
  const range = entryOf(INITIAL_PRESSURE_RANGES, mode);
  return Math.min(Math.max(rounded, range.min), range.max);
}

/**
 * The result of a measurement that ends now: the snapshot of the server at this moment (not
 * live), whole mmHg, the MAP and the stars (C3-NBP-010, C3-NBP-020, C3-NBP-021).
 *
 * @param patient - The latest snapshot of the server, or `undefined` before the first one.
 * @param wallEpochMs - The wall clock time of the result.
 * @returns The result, or `undefined` for a patient without a systolic or diastolic pressure
 *   (pulseless, or no snapshot yet; `NIBP no signal`, C3-NBP-025, OQ-626, OQ-766).
 */
export function resultOf(
  patient: PatientSnapshot | undefined,
  wallEpochMs: number,
): NibpResult | undefined {
  if (patient === undefined) {
    return undefined;
  }
  const { systolic, diastolic } = patient.vitals;
  if (systolic === null || diastolic === null) {
    return undefined;
  }
  const shownSystolic = Math.round(systolic);
  const shownDiastolic = Math.round(diastolic);
  return {
    systolic: shownSystolic,
    diastolic: shownDiastolic,
    mean: meanOf(shownSystolic, shownDiastolic),
    stars: starsOf(patient),
    wallEpochMs,
  };
}

import type { PacedVitals } from "@openresus/protocol";

import { currentPacingResponse } from "./pacing-response.js";
import { meanPressure, roundVital } from "./vital-values.js";

import type { PacingDemand, PatientState } from "./patient-state.js";
import type { VitalValues } from "./vital-values.js";

/** While the pacing pause control is held, the device paces at this fraction of the set rate. */
export const PACING_PAUSED_RATE_FACTOR = 0.25;

/** EtCO2 in mmHg during CPR with quality 0. */
export const CPR_ETCO2_BASE_MMHG = 10;

/** Rise of EtCO2 in mmHg from CPR quality 0 to quality 1 (the 10-20 mmHg of the physiology document). */
export const CPR_ETCO2_SPAN_MMHG = 10;

/**
 * Whether the device delivers no pulse at all: it is paused and the pause is `stopped`
 * (MonitorC3, C3-PAC-099). A pause without a kind, or `quarterRate`, still paces at a reduced rate.
 *
 * @param pacing - The last pacing report.
 * @returns `true` while no pulse is delivered because of a stopped pause.
 */
export function isPacingStopped(pacing: PacingDemand): boolean {
  return pacing.paused && pacing.pauseKind === "stopped";
}

/**
 * Rate at which the device delivers pacing pulses.
 *
 * @param pacing - The last pacing report.
 * @returns The set rate, a quarter of it while paused, or 0 while the pause is `stopped`, in
 *   pulses per minute.
 */
export function effectivePacingRate(pacing: PacingDemand): number {
  if (isPacingStopped(pacing)) {
    return 0;
  }
  return pacing.paused ? pacing.rateBpm * PACING_PAUSED_RATE_FACTOR : pacing.rateBpm;
}

/**
 * Whether pacing captures the heart: the therapy pads are attached (the pacing
 * current reaches the heart only through them), pacing is on, the current
 * reaches the patient's capture threshold and the pacing rate is above the
 * intrinsic rate. The pacing mode (demand or not) is a device concern and is
 * not looked at.
 *
 * @param state - The patient state.
 * @param intrinsicHr - The patient's own heart rate in beats per minute.
 * @returns `true` when the paced rate drives the heart.
 */
export function isPacingCaptured(state: PatientState, intrinsicHr: number): boolean {
  const pacing = state.pacing;
  return (
    state.attachments.pads &&
    pacing !== null &&
    pacing.on &&
    !isPacingStopped(pacing) &&
    pacing.currentMa >= state.pacingResponse.captureThresholdMa &&
    effectivePacingRate(pacing) > intrinsicHr
  );
}

/**
 * Whether the paced values apply: pacing captures the heart electrically and the patient also
 * captures mechanically, which its rhythm must allow (PM-03, `currentPacingResponse`). The patient
 * then has the vitals of its pacing response.
 *
 * @param state - The patient state.
 * @param captured - Whether pacing captures the heart.
 * @returns `true` when the vitals come from `pacingResponse.pacedVitals`.
 */
export function usesPacedVitals(state: PatientState, captured: boolean): boolean {
  return captured && currentPacingResponse(state).mechanicalCapture;
}

/**
 * The vitals with the paced values in place of SpO2 and the blood pressure: SpO2, systolic and
 * diastolic pressure rounded as a snapshot shows them, the mean pressure derived from those two
 * (PM-03). Every other vital stays.
 *
 * @param values - The rounded vitals of the patient.
 * @param paced - The vitals of the pacing response.
 * @returns The vitals while paced.
 */
export function withPacedVitals(values: VitalValues, paced: PacedVitals): VitalValues {
  const systolic = roundVital("systolic", paced.systolic);
  const diastolic = roundVital("diastolic", paced.diastolic);
  return {
    ...values,
    spo2: roundVital("spo2", paced.spo2),
    systolic,
    diastolic,
    mean: meanPressure(systolic, diastolic),
  };
}

/**
 * Whether the patient has a palpable pulse. When pacing captures the heart, the pulse follows the
 * pacing response alone (PM-03): present when the patient also captures mechanically, which the
 * rhythm must allow, and the (paced) systolic pressure reaches the threshold, and never without
 * mechanical capture; a forced measurement has no effect then. Without capture the rhythm
 * must be perfusing and the systolic pressure reach the threshold, or the instructor forces the
 * measurement (`flags.forceMeasurable`, VO-01), which has no effect on a rhythm that is not
 * perfusing.
 *
 * @param state - The patient state.
 * @param systolic - Systolic pressure in mmHg that the snapshot shows (the paced one while paced values apply).
 * @param captured - Whether pacing captures the heart.
 * @returns `true` when a pulse is present.
 */
export function isPulsePresent(state: PatientState, systolic: number, captured: boolean): boolean {
  if (captured) {
    return currentPacingResponse(state).mechanicalCapture && systolic >= state.pulseThresholdMmHg;
  }
  return (
    state.rhythm.category === "perfusing" &&
    (state.flags.forceMeasurable || systolic >= state.pulseThresholdMmHg)
  );
}

/**
 * EtCO2 during CPR.
 *
 * @param cprQuality - Quality of the compressions, 0 to 1.
 * @returns `10 + 10 * cprQuality` mmHg.
 */
export function cprEtco2(cprQuality: number): number {
  return CPR_ETCO2_BASE_MMHG + CPR_ETCO2_SPAN_MMHG * cprQuality;
}

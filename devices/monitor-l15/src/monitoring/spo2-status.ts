import type { PatientSnapshot } from "@openresus/protocol";

/**
 * What the patient says about the SpO2 module (13-statechart, spo2 region):
 * pure questions on a snapshot.
 */

/** Warm-up after power on in milliseconds (L15-SPO-001); the machine takes it from `modules.spo2AtMs`. */
export const SPO2_WARMUP_MS = 20_000;

/** The area goes inactive this long after the sensor was detected missing, in milliseconds (L15-SPO-002). */
export const SPO2_INACTIVE_MS = 10_000;

/** How long the COHb or MetHb view shows in milliseconds (L15-SPO-006). */
export const SPO2_VIEW_MS = 10_000;

/** The advisory number toggles every half second: 1 Hz (L15-SPO-009). */
export const ADVISORY_BLINK_MS = 500;

/** COHb in percent above which the advisory shows (L15-SPO-009). */
export const COHB_ADVISORY_PERCENT = 10;

/** MetHb in percent above which the advisory shows (L15-SPO-009). */
export const METHB_ADVISORY_PERCENT = 3;

/** Perfusion index in percent below which the perfusion is low (L15-SPO-005, OQ-259). */
export const LOW_PERFUSION_INDEX_PERCENT = 0.3;

/** The delay of a pulse after its QRS in milliseconds, as the waveform engine draws the pleth. */
export const PULSE_DELAY_MS = 200;

/** Which advisory the vitals call for (L15-SPO-009). */
export type AdvisoryKind = "none" | "cohb" | "methb";

/**
 * Whether the probe is on and the heart gives a pulse (SP06, SP07).
 *
 * @param patient - The snapshot.
 * @returns `true` when the oximeter can measure.
 */
export function hasPulse(patient: PatientSnapshot | undefined): boolean {
  return patient?.attachments.spo2Probe === true && patient.flags.pulsePresent;
}

/**
 * Whether the perfusion is too low to measure well (SP08, SP09).
 *
 * @param patient - The snapshot.
 * @returns `true` when the perfusion index is below the threshold.
 */
export function isLowPerfusion(patient: PatientSnapshot | undefined): boolean {
  const index = patient?.vitals.perfusionIndex ?? null;
  return index !== null && index < LOW_PERFUSION_INDEX_PERCENT;
}

/**
 * The advisory the vitals call for (SP12, SP14): COHb above 10 % first, then MetHb above 3 %.
 *
 * @param patient - The snapshot.
 * @returns The advisory; `none` while the probe is off or the values are below the thresholds.
 */
export function advisoryOf(patient: PatientSnapshot | undefined): AdvisoryKind {
  if (patient?.attachments.spo2Probe !== true) {
    return "none";
  }
  if ((patient.vitals.cohb ?? 0) > COHB_ADVISORY_PERCENT) {
    return "cohb";
  }
  return (patient.vitals.methb ?? 0) > METHB_ADVISORY_PERCENT ? "methb" : "none";
}

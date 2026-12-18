import type { PatientSnapshot } from "@openresus/protocol";

import type { NibpCategory } from "./nibp-constants.js";
import type { NibpInput, NibpPatient } from "./nibp-model.js";
import type { NibpSettings } from "./nibp-settings.js";

/** A patient who is not there: no cuff and no values. */
const NO_PATIENT: NibpPatient = {
  cuffOn: false,
  hr: undefined,
  systolic: undefined,
  diastolic: undefined,
  mean: undefined,
};

/** A vital that is null is not available. */
function available(vital: number | null): number | undefined {
  return vital ?? undefined;
}

/** What a step reads of the patient snapshot (04, "Server interface"). */
function patientOf(patient: PatientSnapshot | undefined): NibpPatient {
  if (patient === undefined) {
    return NO_PATIENT;
  }
  const { vitals, attachments } = patient;
  return {
    cuffOn: attachments.nibpCuff,
    hr: available(vitals.hr),
    systolic: available(vitals.systolic),
    diastolic: available(vitals.diastolic),
    mean: available(vitals.mean),
  };
}

/**
 * What a step of the NIBP reads: the NIBP settings in force, the patient category and the patient.
 * A patient who is not there has no cuff and no values (04, "Server interface").
 *
 * @param settings - The NIBP settings in force.
 * @param category - The patient category in force.
 * @param patient - The latest patient snapshot, or `undefined` before the first one.
 * @returns The input.
 */
export function nibpInputOf(
  settings: NibpSettings,
  category: NibpCategory,
  patient: PatientSnapshot | undefined,
): NibpInput {
  return { settings, category, patient: patientOf(patient) };
}

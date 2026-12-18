import type { MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import type { NibpInput, NibpPatient } from "./nibp-model.js";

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
 * What a step of the NIBP reads: the NIBP settings in force and the patient. A patient who is not
 * there has no cuff and no values (04, "Server interface").
 *
 * @param settings - The settings in force.
 * @param patient - The latest patient snapshot, or `undefined` before the first one.
 * @param localOffsetMs - The local time of day minus the session clock (B8-NBP-041).
 * @returns The input.
 */
export function nibpInputOf(
  settings: MonitorB8SetupProfile,
  patient: PatientSnapshot | undefined,
  localOffsetMs: number,
): NibpInput {
  return { settings: settings.nibp, patient: patientOf(patient), localOffsetMs };
}

import type { TwelveLeadInputs } from "@openresus/device-sdk/twelve-lead";
import type { PatientSnapshot } from "@openresus/protocol";

/**
 * The inputs of the ECG that a patient snapshot gives (B8-L12-010): the rhythm, the ECG pathology,
 * the compressions, the motion and noise flags and the ECG cable with the electrodes that are off.
 * MonitorB8 has no pacer and no shock, so these are all.
 *
 * @param patient - The patient snapshot the device applies.
 * @returns The inputs of one history segment.
 */
export function historyInputsOf(patient: PatientSnapshot): TwelveLeadInputs {
  return {
    rhythm: patient.rhythm,
    ecgPathology: patient.ecgPathology,
    cpr: { inProgress: patient.flags.cprInProgress, quality: patient.flags.cprQuality },
    motion: patient.flags.motion,
    ecgNoise: patient.flags.ecgNoise,
    ecgLeads: patient.attachments.ecgLeads,
  };
}

import type { PatientSnapshot } from "@openresus/protocol";

/** What the CO2 channel sees of the patient (04, "CO2"). */
export interface Co2Look {
  /** The sampling line is on the airway (`attachments.co2Line`). */
  readonly lineOn: boolean;
  /**
   * The EtCO2 in mmHg that chest compressions alone bring out of a patient who does not breathe and
   * is not ventilated; `undefined` without it (D3-CO2-013).
   */
  readonly compressionEtco2: number | undefined;
}

/** Whether the patient breathes or is ventilated: the capnogram has breaths. */
function hasBreaths(patient: PatientSnapshot): boolean {
  return (patient.vitals.rr ?? 0) > 0;
}

/** The EtCO2 of compressions without breaths (D3-CO2-013): the waveform engine draws a small pulse for each one then. */
function compressionEtco2Of(patient: PatientSnapshot): number | undefined {
  const { cprInProgress, cprQuality } = patient.flags;
  const etco2 = patient.vitals.etco2 ?? 0;
  return cprInProgress && cprQuality > 0 && etco2 > 0 && !hasBreaths(patient) ? etco2 : undefined;
}

/**
 * What the CO2 channel sees of a patient.
 *
 * @param patient - The patient snapshot; `undefined` before the first one.
 * @returns The sampling line and the CO2 of compressions.
 */
export function co2LookOf(patient: PatientSnapshot | undefined): Co2Look {
  return {
    lineOn: patient?.attachments.co2Line === true,
    compressionEtco2: patient === undefined ? undefined : compressionEtco2Of(patient),
  };
}

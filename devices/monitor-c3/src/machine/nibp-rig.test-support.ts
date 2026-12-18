import { click, sendPatient, snapshotOf } from "./harness.test-support.js";
import { monitoringRig, patientWith } from "./monitoring-rig.test-support.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { NibpState } from "../nibp/nibp-model.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

/** The patient of the NIBP tests: the cuff on and 123 / 83 mmHg, which give MAP 96 (C3-NBP-010). */
export const CUFFED: PatientOverrides = {
  attachments: { nibpCuff: true },
  vitals: { systolic: 123, diastolic: 83 },
};

/**
 * A device that is switched on in monitoring mode with a patient who has the cuff on.
 *
 * @param patient - What differs from {@link CUFFED}.
 * @param options - More options of the harness.
 * @returns The running machine.
 */
export function nibpRig(patient: PatientOverrides = {}, options: HarnessOptions = {}): Harness {
  return monitoringRig(
    { ...CUFFED, ...patient, attachments: { ...CUFFED.attachments, ...patient.attachments } },
    options,
  );
}

/** The NIBP part of the context. */
export function nibpOf(harness: Harness): NibpState {
  return snapshotOf(harness).context.nibp;
}

/** Presses `NIBP` (softkey 6) and opens the user interface. */
export function openNibp(harness: Harness): void {
  click(harness, "soft6");
}

/** Presses `Start` or `Stop` (softkey 6) while the user interface is open. */
export function pressStart(harness: Harness): void {
  click(harness, "soft6");
}

/** The device with the user interface open. */
export function openedRig(patient: PatientOverrides = {}, options: HarnessOptions = {}): Harness {
  const harness = nibpRig(patient, options);
  openNibp(harness);
  return harness;
}

/** A new patient snapshot with some fields changed, given to the machine as the runtime does. */
export function changePatient(harness: Harness, overrides: PatientOverrides): void {
  sendPatient(harness, patientWith({ ...CUFFED, ...overrides }));
}

/** The time a realistic measurement at 180 mmHg takes from `Start` to the result in ms (C3-NBP-009). */
export const REALISTIC_180_MS = 36_725;

/** The text keys of the NIBP on the status/alarm line. */
export function nibpTexts(harness: Harness): readonly string[] {
  return snapshotOf(harness)
    .context.messages.technical.map((entry) => entry.key)
    .filter((key) => key.startsWith("nibp"));
}

import { powerOn, send, snapshotOf, startMachine } from "../machine/harness.test-support.js";
import { patientWith } from "../screen/patient.test-support.js";
import { factoryProfile } from "../setup-profile.js";

import type { Harness, HarnessOptions } from "../machine/harness.test-support.js";
import type { PatientOverrides } from "../screen/patient.test-support.js";
import type { SetupProfile } from "../setup-profile.js";
import type { MonitoringContext } from "./state.js";

/** The factory profile with the SpO2 tone on (volume 5 at power on, OQ-192). */
export const SPO2_TONE_PROFILE: SetupProfile = {
  ...factoryProfile,
  monitoring: { ...factoryProfile.monitoring, spo2Tone: true },
};

/**
 * Starts the machine, powers it on and shows it a patient.
 *
 * @param overrides - Fields of the patient to change.
 * @param options - Options of the harness.
 * @returns The running machine, on, at the time the home screen appears.
 */
export function monitoredMachine(
  overrides: PatientOverrides = {},
  options: HarnessOptions = {},
): Harness {
  const harness = startMachine(options);
  powerOn(harness);
  showPatient(harness, overrides);
  return harness;
}

/**
 * Sends the machine a new patient snapshot.
 *
 * @param harness - The running machine.
 * @param overrides - Fields of the patient to change from the standard patient.
 */
export function showPatient(harness: Harness, overrides: PatientOverrides = {}): void {
  send(harness, { type: "patient.updated", snapshot: patientWith(overrides) });
}

/**
 * The monitoring state of the machine now.
 *
 * @param harness - The running machine.
 * @returns The context of the monitoring regions.
 */
export function monitoringOf(harness: Harness): MonitoringContext {
  return snapshotOf(harness).context.monitoring;
}

/**
 * The keys of the messages that are active, without the 3 s `selfTestPassed` of the boot.
 *
 * @param harness - The running machine.
 * @returns The message keys, oldest first.
 */
export function shownMessages(harness: Harness): readonly string[] {
  return snapshotOf(harness)
    .context.messages.active.map((message) => message.key)
    .filter((key) => key !== "selfTestPassed");
}

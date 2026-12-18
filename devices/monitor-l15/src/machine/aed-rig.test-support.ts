import type { Flags } from "@openresus/protocol";

import { patientWith } from "../screen/patient.test-support.js";
import { aedTrainingProfile } from "../setup-profiles.js";
import { patientInRhythm } from "../therapy/rhythms.test-support.js";
import { powerOn, send, snapshotOf, startMachine } from "./harness.test-support.js";
import { tap } from "./therapy-rig.test-support.js";

import type { PatientOverrides } from "../screen/patient.test-support.js";
import type { SetupProfile } from "../setup-profile.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

/** The states of the AED protocol that the tests tell apart. */
export type AedStateName =
  | "connectCable"
  | "connectElectrodes"
  | "pushAnalyze"
  | "analyzing"
  | "motion"
  | "shockAdvised"
  | "chargeComplete"
  | "charged"
  | "disarming"
  | "energyDelivered"
  | "noShockAdvised"
  | "cprStart"
  | "cprCountdown"
  | "pulseCheck";

/** The analysis time in milliseconds (L15-AED-013, OQ-127). */
export const ANALYSIS_TIME_MS = 5400;

/** The charge time to 200 J in milliseconds (L15-MAN-012). */
export const CHARGE_200_TIME_MS = 5700;

/**
 * The setup of the AED start: manual access through `aed...`, channel 1 on `Paddles`. The start is
 * `realistic`, so that `powerOn` ends with the 8 s of the boot and the timings of the AED protocol
 * run from the end of it (L15-PWR-042 has its own tests).
 */
export const AED_PROFILE: SetupProfile = {
  ...aedTrainingProfile,
  simulation: { ...aedTrainingProfile.simulation, startMode: "realistic" },
};

/** The setup of the advisory start: manual access through `aed...`, channel 1 on an ECG lead (TH006). */
export const ADVISORY_PROFILE: SetupProfile = {
  ...AED_PROFILE,
  monitoring: { ...AED_PROFILE.monitoring, channel1Default: "II" },
};

/**
 * A device in AED mode. The patient is shown before the power on, so the start row sees the pads.
 *
 * @param overrides - Fields of the patient to change.
 * @param options - Options of the harness; the setup is the AED profile unless given.
 * @returns The running machine at the end of the boot.
 */
export function aedMachine(
  overrides: PatientOverrides = {},
  options: HarnessOptions = {},
): Harness {
  const harness = startMachine({ setup: AED_PROFILE, ...options });
  send(harness, { type: "patient.updated", snapshot: patientWith(overrides) });
  powerOn(harness);
  return harness;
}

/**
 * A device in AED mode whose therapy cable is faulty before the power on (TH002).
 *
 * @param overrides - Fields of the patient to change.
 * @returns The running machine at the end of the boot.
 */
export function aedMachineWithFaultyCable(overrides: PatientOverrides = {}): Harness {
  const harness = startMachine({ setup: AED_PROFILE });
  send(harness, { type: "server.cableFault" });
  send(harness, { type: "patient.updated", snapshot: patientWith(overrides) });
  powerOn(harness);
  return harness;
}

/**
 * A device in advisory monitoring with a patient.
 *
 * @param overrides - Fields of the patient to change.
 * @returns The running machine in `advisory.monitoring` (or `checkPatient` for a shockable patient).
 */
export function advisoryMachine(overrides: PatientOverrides = {}): Harness {
  return aedMachine(overrides, { setup: ADVISORY_PROFILE });
}

/** A device in advisory monitoring with a patient in a rhythm of the catalogue (TH010). */
export function advisoryMachineInRhythm(id: string): Harness {
  return aedMachineInRhythm(id, { setup: ADVISORY_PROFILE });
}

/** A device in AED mode with a patient in a rhythm of the catalogue. */
export function aedMachineInRhythm(id: string, options: HarnessOptions = {}): Harness {
  const harness = startMachine({ setup: AED_PROFILE, ...options });
  send(harness, { type: "patient.updated", snapshot: patientInRhythm(id) });
  powerOn(harness);
  return harness;
}

/**
 * Whether the AED protocol is in a state.
 *
 * @param harness - The running machine.
 * @param name - A state of `therapy.aed`.
 * @returns True when the state is active.
 */
export function inAed(harness: Harness, name: AedStateName): boolean {
  return snapshotOf(harness).matches({ on: { therapy: { aed: name } } });
}

/** Takes the pads off the patient. */
export function padsOff(harness: Harness, overrides: PatientOverrides = {}): void {
  send(harness, {
    type: "patient.updated",
    snapshot: patientWith({ ...overrides, attachments: { ...overrides.attachments, pads: false } }),
  });
}

/** Puts the pads on the patient again. */
export function padsOn(harness: Harness, overrides: PatientOverrides = {}): void {
  send(harness, {
    type: "patient.updated",
    snapshot: patientWith({ ...overrides, attachments: { ...overrides.attachments, pads: true } }),
  });
}

/** The messages of the message area, keys only. */
export function messagesOf(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.messages.active.map((message) => message.key);
}

/** The voices said so far, with the ones of a given kind only when a prefix is given. */
export function voicesOf(harness: Harness, ...ids: readonly string[]): readonly string[] {
  return ids.length === 0 ? harness.voices : harness.voices.filter((id) => ids.includes(id));
}

/** Forgets what the recorders hold, so a step can assert on what it did. */
export function forgetEffects(harness: Harness): void {
  harness.tones.length = 0;
  harness.stoppedTones.length = 0;
  harness.voices.length = 0;
  harness.actions.length = 0;
  harness.logs.length = 0;
}

/** Presses ANALYZE. */
export function pressAnalyze(harness: Harness): void {
  tap(harness, "analyze");
}

/** Runs the machine from ANALYZE through the analysis of a shockable patient to `aed.shockAdvised`. */
export function analyseToShockAdvised(harness: Harness): void {
  pressAnalyze(harness);
  harness.clock.advanceBy(ANALYSIS_TIME_MS);
}

/** Runs the machine on to `aed.charged` (charge to 200 J and 1.0 s of `Available`). */
export function chargeUpAed(harness: Harness): void {
  harness.clock.advanceBy(CHARGE_200_TIME_MS + 1000);
}

/** The logged texts. */
export function logTexts(harness: Harness): readonly string[] {
  return harness.logs.map((entry) => entry.text);
}

/**
 * Shows the machine a patient in a rhythm of the catalogue with changed flags.
 *
 * @param harness - The running machine.
 * @param rhythmId - The ID of the rhythm.
 * @param flags - Patient flags to change, for example `{ motion: true }`.
 * @param pads - Whether the pads are on the patient.
 */
export function showRhythm(
  harness: Harness,
  rhythmId: string,
  flags: Partial<Flags> = {},
  pads = true,
): void {
  const patient = patientInRhythm(rhythmId);
  send(harness, {
    type: "patient.updated",
    snapshot: {
      ...patient,
      flags: { ...patient.flags, ...flags },
      attachments: { ...patient.attachments, pads },
    },
  });
}

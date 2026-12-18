import type { PatientSnapshot } from "@openresus/protocol";

import {
  SINUS_60,
  cabledPatient,
  fiveWirePatient,
  patientWith,
} from "../monitoring/patient.test-support.js";
import { ecgFactsOf, ecgPromptsOf, ecgSettingsOf } from "./ecg-selectors.js";
import { co2FactsOf, co2PromptsOf, spo2FactsOf } from "./measurement-selectors.js";

import type { EcgSettings } from "../monitoring/ecg-settings.js";
import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { EcgFacts } from "./ecg-selectors.js";
import type { MachineRig } from "./machine-rig.test-support.js";
import type { Co2Facts, Spo2Facts } from "./measurement-selectors.js";

/** Gives the machine a patient snapshot, as the runtime does. */
export function showPatient(rig: MachineRig, patient: PatientSnapshot = cabledPatient()): void {
  rig.send({ type: "patient.updated", snapshot: patient });
}

/** The patient with the 5-wire cable. */
export function showFiveWire(rig: MachineRig): void {
  showPatient(rig, fiveWirePatient());
}

/**
 * Sends QRS complexes of a regular rhythm: each after `intervalMs`, with the clock moved to it, as
 * the QRS detector reports them.
 *
 * @param rig - The machine.
 * @param count - The number of beats.
 * @param intervalMs - The R-R interval.
 */
export function beats(rig: MachineRig, count: number, intervalMs = 1000): void {
  for (let beat = 0; beat < count; beat += 1) {
    rig.advance(intervalMs);
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
  }
}

/** The ECG facts of the machine now. */
export function factsOf(rig: MachineRig): EcgFacts {
  return ecgFactsOf(rig.snapshot());
}

/** The ECG settings in force. */
export function ecgOf(rig: MachineRig): EcgSettings {
  return ecgSettingsOf(rig.snapshot());
}

/** Whether `Learning ECG` shows in the prompt area now. */
export function isLearningShown(rig: MachineRig): boolean {
  return ecgPromptsOf(rig.snapshot()).some((prompt) => prompt.key === "learningEcg");
}

/**
 * Puts the CO2 module in `Standby`: its start-up and zeroing prompts stay out of the prompt area, for
 * the tests of the other sources of the prompt area (D3-MSG-004: the notice, the mark, `Learning ECG`).
 *
 * @param rig - The machine.
 */
export function quietCo2(rig: MachineRig): void {
  const settings = rig.snapshot().context.traineeSettings;
  rig.send({
    type: "trainee.settingsChanged",
    settings: { ...settings, co2: { ...settings.co2, operatingMode: "standby" } },
  });
}

/** The sinus rhythm the tests use: 60 per minute. */
export const RHYTHM = SINUS_60;

/** The patient with the 3-wire cable, the SpO2 probe and the sampling line on, with the changes of a test. */
export function sensorPatient(overrides: PatientOverrides = {}): PatientSnapshot {
  return patientWith({
    ...overrides,
    attachments: {
      ecgLeads: { set: "limb3", off: [] },
      spo2Probe: true,
      co2Line: true,
      ...overrides.attachments,
    },
  });
}

/** The SpO2 and PR facts of the machine now. */
export function spo2FactsFor(rig: MachineRig): Spo2Facts {
  return spo2FactsOf(rig.snapshot());
}

/** The CO2 facts of the machine now. */
export function co2FactsFor(rig: MachineRig): Co2Facts {
  return co2FactsOf(rig.snapshot());
}

/** The keys of the CO2 prompts that show now. */
export function co2PromptKeys(rig: MachineRig): readonly string[] {
  return co2PromptsOf(rig.snapshot()).map((prompt) => prompt.key);
}

/**
 * Reports the end of an exhalation at the time of the clock, as the breath detector does.
 *
 * @param rig - The machine rig.
 * @param riseAgoMs - How long before the end the exhalation rose above the threshold; 0 for a breath that rose after everything the test looks at.
 */
export function breathEnd(rig: MachineRig, riseAgoMs = 0): void {
  rig.send({ type: "patient.breathEnd", at: rig.clock.now(), riseAt: rig.clock.now() - riseAgoMs });
}

import type { DecisionOverride } from "@openresus/device-sdk/shock-advisory";

import { entryOf } from "../lookup.js";
import {
  ASYSTOLE,
  FINE_FIBRILLATION,
  VENTRICULAR_FIBRILLATION,
  cabledPatient,
} from "../monitoring/patient.test-support.js";
import { chargeTimeMs } from "../therapy/charge-time.js";
import { manualRig, tapKey } from "./manual-rig.test-support.js";

import type { AedPhase, AedState } from "../aed/aed-model.js";
import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { MachineRig } from "./machine-rig.test-support.js";
import type { ManualRigOptions } from "./manual-rig.test-support.js";

/** The patient of the shockable scenes: the pads on a patient in coarse ventricular fibrillation with no pulse. */
export const SHOCKABLE: PatientOverrides = {
  attachments: { pads: true },
  rhythm: VENTRICULAR_FIBRILLATION,
  flags: { pulsePresent: false },
};

/** The patient of the non-shockable scenes: the pads on a patient in asystole. */
export const NOT_SHOCKABLE: PatientOverrides = {
  attachments: { pads: true },
  rhythm: ASYSTOLE,
  flags: { pulsePresent: false },
};

/** The patient in fine ventricular fibrillation: an intermediate rhythm, no shock by default. */
export const FINE_VF: PatientOverrides = {
  attachments: { pads: true },
  rhythm: FINE_FIBRILLATION,
  flags: { pulsePresent: false },
};

/** A device switched on into AED mode, past the lamp test, with the pads on a patient in coarse VF unless the test says otherwise. */
export function aedRig(options: ManualRigOptions = {}): MachineRig {
  return manualRig({ position: "aed", patient: SHOCKABLE, ...options });
}

/** The AED state of the machine. */
export function aedOf(rig: MachineRig): AedState | undefined {
  return rig.snapshot().context.therapy.aed;
}

/** The AED state's name; `undefined` outside AED mode. */
export function phaseOf(rig: MachineRig): AedPhase | undefined {
  return aedOf(rig)?.phase;
}

/** Gives the machine a patient snapshot. */
export function showPatient(rig: MachineRig, overrides: PatientOverrides): void {
  rig.send({ type: "patient.updated", snapshot: cabledPatient(overrides) });
}

/** The instructor's forced decision. */
export function force(rig: MachineRig, decision: DecisionOverride): void {
  rig.send({ type: "server.forceDecision", decision });
}

/** Runs the clock to the decision of the analysis and on to charge done; returns after charge done. */
export function advanceToCharged(rig: MachineRig, energyJ = 200): void {
  rig.advance(6000 + 2600 + chargeTimeMs(energyJ as 200));
}

/** The states in which a charge is announced, filling or stored. */
export type ChargePhaseId = "shockAdvised" | "charging" | "charged";

/** The time from the start of an analysis to the beginning of each charge state (the factory profile, 200 J, usable electrodes). */
const CHARGE_PHASE_MS: Readonly<Record<ChargePhaseId, number>> = {
  shockAdvised: 6000,
  charging: 6000 + 2600,
  charged: 6000 + 2600 + 2900,
};

/** Runs the clock from the start of an analysis of a shockable patient to the beginning of a charge state. */
export function advanceToChargePhase(rig: MachineRig, phase: ChargePhaseId): void {
  rig.advance(entryOf(CHARGE_PHASE_MS, phase));
}

/** Presses the Shock key. */
export function shock(rig: MachineRig): void {
  tapKey(rig, "shock");
}

/** The voice prompts planned so far as `id trigger` lines. */
export function voicesOf(rig: MachineRig): readonly string[] {
  return rig.sound.voices.map((voice) => `${voice.id} ${voice.trigger}`);
}

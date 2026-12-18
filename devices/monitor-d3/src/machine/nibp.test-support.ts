import type { DeviceAction } from "@openresus/protocol";

import { patientWith } from "../monitoring/patient.test-support.js";
import { showPatient } from "./monitoring.test-support.js";

import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { NibpState } from "../nibp/nibp-model.js";
import type { MachineRig } from "./machine-rig.test-support.js";

/** The shape that selects the actions of one type. */
interface ActionType<TType extends string> {
  readonly type: TType;
}

/** A `nibpMeasured` action. */
export type NibpMeasuredAction = Extract<DeviceAction, ActionType<"nibpMeasured">>;

/** A `nibpFailed` action. */
export type NibpFailedAction = Extract<DeviceAction, ActionType<"nibpFailed">>;

/** Gives the machine a patient with the NIBP cuff on (120/80, mean 93, HR 60) or another one. */
export function showCuff(rig: MachineRig, overrides: PatientOverrides = {}): void {
  showPatient(
    rig,
    patientWith({ ...overrides, attachments: { nibpCuff: true, ...overrides.attachments } }),
  );
}

/** The NIBP state of the machine. */
export function nibpOf(rig: MachineRig): NibpState {
  return rig.snapshot().context.nibp;
}

/** The `nibpMeasured` actions that the device sent, oldest first. */
export function measuredOf(rig: MachineRig): readonly NibpMeasuredAction[] {
  return rig.actions.flatMap((action) => (action.type === "nibpMeasured" ? [action] : []));
}

/** The `nibpFailed` actions that the device sent, oldest first. */
export function failedOf(rig: MachineRig): readonly NibpFailedAction[] {
  return rig.actions.flatMap((action) => (action.type === "nibpFailed" ? [action] : []));
}

/** How many times `tone-nibp-done` was requested. */
export function doneTones(rig: MachineRig): number {
  return rig.sound.plays.filter((play) => play.id === "tone-nibp-done").length;
}

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { DeviceAction, MonitorD3SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { cabledPatient } from "../monitoring/patient.test-support.js";
import { softKeySlotsOf } from "./input-selectors.js";
import { createRunningRig } from "./machine-rig.test-support.js";
import { tapKey } from "./manual-rig.test-support.js";
import { pacerAlarmFactsIn, pacerStatusKeyOf } from "./pacer-selectors.js";

import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { PacerAlarmFact } from "../pacer/pacer-alarm-facts.js";
import type { PacerStatusKey } from "../pacer/pacer-conditions.js";
import type { PacerState } from "../pacer/pacer-model.js";
import type { KeyId } from "./events.js";
import type { MachineRig, RigOptions } from "./machine-rig.test-support.js";

/** The shape that selects the actions of one type. */
interface ActionType<TType extends string> {
  readonly type: TType;
}

/** The `pacingChanged` action as the device sends it. */
export type PacingChangedAction = Extract<DeviceAction, ActionType<"pacingChanged">>;

/** What a Pacer mode test changes in the factory profile. */
export interface PacerProfileOptions {
  readonly pacer?: Partial<MonitorD3SetupProfile["pacer"]>;
  readonly manual?: Partial<MonitorD3SetupProfile["manual"]>;
  readonly simulation?: Partial<MonitorD3SetupProfile["simulation"]>;
  readonly ecg?: Partial<MonitorD3SetupProfile["ecg"]>;
  readonly display?: Partial<MonitorD3SetupProfile["display"]>;
}

/** The factory profile with mains on and the changes of a test. */
export function pacerProfile(options: PacerProfileOptions = {}): MonitorD3SetupProfile {
  const base = monitorD3FactoryProfile;
  return {
    ...base,
    pacer: { ...base.pacer, ...options.pacer },
    manual: { ...base.manual, ...options.manual },
    ecg: { ...base.ecg, ...options.ecg },
    display: { ...base.display, ...options.display },
    simulation: { ...base.simulation, mains: true, ...options.simulation },
  };
}

/** What a Pacer mode rig is made from. */
export interface PacerRigOptions extends PacerProfileOptions {
  /** The mode the device is switched on into; Pacer mode by default. */
  readonly position?: "monitor" | "manual" | "pacer" | "aed";
  /** The pads are on the patient; they are by default. */
  readonly pads?: boolean;
  /** What differs in the patient; the 3-wire cable is on with every electrode by default. */
  readonly patient?: PatientOverrides;
  /** Show no patient at all. */
  readonly noPatient?: boolean;
  readonly rig?: RigOptions;
}

/** A device switched on into Pacer mode, past the lamp test, with a patient that wears the pads and the 3-wire cable. */
export function pacerRig(options: PacerRigOptions = {}): MachineRig {
  const rig = createRunningRig(options.position ?? "pacer", {
    setup: pacerProfile(options),
    ...options.rig,
  });
  if (options.noPatient !== true) {
    showPatient(rig, {
      ...options.patient,
      attachments: { pads: options.pads ?? true, ...options.patient?.attachments },
    });
  }
  return rig;
}

/** Gives the machine a patient snapshot with the 3-wire cable on. */
export function showPatient(rig: MachineRig, overrides: PatientOverrides = {}): PatientSnapshot {
  const snapshot = cabledPatient(overrides);
  rig.send({ type: "patient.updated", snapshot });
  return snapshot;
}

/** The pacer of the machine; the test fails outside Pacer mode. */
export function pacerOf(rig: MachineRig): PacerState {
  const { pacer } = rig.snapshot().context;
  if (pacer === undefined) {
    throw new Error("the device is not in Pacer mode");
  }
  return pacer;
}

/** Whether the machine has a pacer. */
export function hasPacer(rig: MachineRig): boolean {
  return rig.snapshot().context.pacer !== undefined;
}

/** The `pacingChanged` actions sent so far, oldest first. */
export function pacingChanges(rig: MachineRig): readonly PacingChangedAction[] {
  return rig.actions.filter(
    (action): action is PacingChangedAction => action.type === "pacingChanged",
  );
}

/** The status text key of the pacer window. */
export function statusKeyOf(rig: MachineRig): PacerStatusKey | undefined {
  return pacerStatusKeyOf(rig.snapshot().context);
}

/** The pacer alarm facts that hold now. */
export function factsOf(rig: MachineRig): readonly PacerAlarmFact[] {
  return pacerAlarmFactsIn(rig.snapshot().context);
}

/** The ids of the pacer alarm facts that hold now. */
export function factIdsOf(rig: MachineRig): readonly string[] {
  return factsOf(rig).map((fact) => fact.id);
}

/** The catalogue keys of the three soft keys; `undefined` for a blank one. */
export function pacerSoftLabels(rig: MachineRig): readonly (string | undefined)[] {
  return softKeySlotsOf(rig.snapshot()).map((slot) => slot.labelKey);
}

/** The labels as the short word after `device.monitorD3.softkey.`. */
export function softWords(rig: MachineRig): readonly (string | undefined)[] {
  return pacerSoftLabels(rig).map((key) => key?.replace("device.monitorD3.softkey.", ""));
}

/** Presses and releases a key or soft key. */
export function tap(rig: MachineRig, key: KeyId): void {
  tapKey(rig, key);
}

/** Starts pacing with `Start Pacing`. */
export function startPacing(rig: MachineRig): void {
  tap(rig, "soft1");
}

/** Stops pacing with `Stop Pacing`. */
export function stopPacing(rig: MachineRig): void {
  tap(rig, "soft1");
}

/** Turns the navigation knob by one detent each. */
export function detents(rig: MachineRig, count: number, direction: 1 | -1 = 1): void {
  for (let index = 0; index < count; index += 1) {
    rig.send({ type: direction === 1 ? "navKnob.rotateCw" : "navKnob.rotateCcw" });
  }
}

/** A press of the navigation knob. */
export function pressKnob(rig: MachineRig): void {
  rig.send({ type: "navKnob.press" });
}

/** A QRS complex of the server rhythm that the device senses. */
export function qrsAt(rig: MachineRig, atMs: number, qrsMs = 90, paced = false): void {
  rig.send({ type: "patient.qrs", at: atMs, qrsMs, ...(paced ? { paced } : {}) });
}

/** The pulse times of the pacer, rounded to whole milliseconds. */
export function pulseTimes(rig: MachineRig): readonly number[] {
  return pacerOf(rig).pulses.map((pulse) => Math.round(pulse.atMs));
}

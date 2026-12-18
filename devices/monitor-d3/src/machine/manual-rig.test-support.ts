import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { DeviceAction, MonitorD3SetupProfile } from "@openresus/protocol";

import { cabledPatient, patientWith } from "../monitoring/patient.test-support.js";
import { chargeTimeMs } from "../therapy/charge-time.js";
import { indicatorsOf } from "./indicators.js";
import { softKeySlotsOf } from "./input-selectors.js";
import { createRunningRig } from "./machine-rig.test-support.js";
import { statusOf } from "./selectors.js";

import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { ManualEnergyJ } from "../therapy/energy-list.js";
import type { TherapyState } from "../therapy/therapy-model.js";
import type { KeyId } from "./events.js";
import type { MachineRig, RigOptions } from "./machine-rig.test-support.js";

/** What a Manual Defib test changes in the factory profile. */
export interface ManualProfileOptions {
  readonly manual?: Partial<MonitorD3SetupProfile["manual"]>;
  readonly simulation?: Partial<MonitorD3SetupProfile["simulation"]>;
  readonly cpr?: Partial<MonitorD3SetupProfile["cpr"]>;
  readonly aed?: Partial<MonitorD3SetupProfile["aed"]>;
  readonly general?: Partial<MonitorD3SetupProfile["general"]>;
  readonly display?: Partial<MonitorD3SetupProfile["display"]>;
}

/** The factory profile with mains on and the changes of a test. */
export function manualProfile(options: ManualProfileOptions = {}): MonitorD3SetupProfile {
  const base = monitorD3FactoryProfile;
  return {
    ...base,
    general: { ...base.general, ...options.general },
    display: { ...base.display, ...options.display },
    manual: { ...base.manual, ...options.manual },
    cpr: { ...base.cpr, ...options.cpr },
    aed: { ...base.aed, ...options.aed },
    simulation: { ...base.simulation, mains: true, ...options.simulation },
  };
}

/** What a Manual Defib rig is made from. */
export interface ManualRigOptions extends ManualProfileOptions {
  /** The mode the device is switched on into; Manual Defib by default. */
  readonly position?: "monitor" | "manual" | "aed" | "pacer";
  /** The pads are on the patient; they are by default. */
  readonly pads?: boolean;
  /** What differs in the patient. */
  readonly patient?: PatientOverrides;
  readonly rig?: RigOptions;
}

/** A device switched on into a mode, past the lamp test, with a patient that wears the pads and a cable. */
export function manualRig(options: ManualRigOptions = {}): MachineRig {
  const rig = createRunningRig(options.position ?? "manual", {
    setup: manualProfile(options),
    ...options.rig,
  });
  rig.send({
    type: "patient.updated",
    snapshot: cabledPatient({
      ...options.patient,
      attachments: { pads: options.pads ?? true, ...options.patient?.attachments },
    }),
  });
  return rig;
}

/** Gives the machine a patient that wears the pads or not. */
export function showPads(rig: MachineRig, pads: boolean): void {
  rig.send({ type: "patient.updated", snapshot: patientWith({ attachments: { pads } }) });
}

/** A press of a key without its release: the key is held. */
export function hold(rig: MachineRig, key: KeyId): void {
  rig.send({ type: `press.${key}` });
}

/** The release of a held key. */
export function letGo(rig: MachineRig, key: KeyId): void {
  rig.send({ type: `release.${key}` });
}

/** A press and a release of a key. */
export function tapKey(rig: MachineRig, key: KeyId): void {
  hold(rig, key);
  letGo(rig, key);
}

/** The therapy of the machine. */
export function therapyOf(rig: MachineRig): TherapyState {
  return rig.snapshot().context.therapy;
}

/** The selected energy in Manual Defib mode. */
export function energyOf(rig: MachineRig): ManualEnergyJ | undefined {
  return therapyOf(rig).manual?.energyJ;
}

/** Selects an energy with the energy keys, from the one in force, by taps. */
export function selectEnergy(rig: MachineRig, energyJ: ManualEnergyJ): void {
  for (let count = 0; count < 25 && energyOf(rig) !== energyJ; count += 1) {
    const current = energyOf(rig) ?? energyJ;
    tapKey(rig, current < energyJ ? "energyUp" : "energyDown");
  }
}

/** Presses Charge and runs the clock to charge done; returns the time of the press. */
export function chargeFully(rig: MachineRig): number {
  const pressedAt = rig.clock.now();
  tapKey(rig, "charge");
  rig.advance(chargeTimeMs(energyOf(rig) ?? 200));
  return pressedAt;
}

/** The device actions of a type sent so far. */
export function actionsOfType(
  rig: MachineRig,
  type: DeviceAction["type"],
): readonly DeviceAction[] {
  return rig.actions.filter((action) => action.type === type);
}

/** The labels of the three soft keys as catalogue keys; `undefined` for a blank one. */
export function softLabels(rig: MachineRig): readonly (string | undefined)[] {
  return softKeySlotsOf(rig.snapshot()).map((slot) => slot.labelKey);
}

/** The sound requests as text: `play tone-key`, `stop tone-charging` and so on. */
export function soundLog(rig: MachineRig): readonly string[] {
  return rig.log.filter(
    (line) =>
      line.startsWith("play ") || line.startsWith("stop ") || line.startsWith("startCharging"),
  );
}

/** Whether the Shock key is in a lit phase at the time of the clock. */
export function shockLit(rig: MachineRig): boolean {
  return indicatorsOf(rig.snapshot(), rig.clock.now()).shockLit;
}

/** The status the device reports. */
export function statusNow(rig: MachineRig): ReturnType<typeof statusOf> {
  return statusOf(rig.snapshot());
}

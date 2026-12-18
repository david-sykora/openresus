import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { createRig, withStartMode } from "./machine-rig.test-support.js";
import { monitorViewOf } from "./selectors.js";

import type { MonitorView } from "../monitoring/monitor-view.js";
import type { MachineRig } from "./machine-rig.test-support.js";

/** The factory profile with changes of some groups and the instant start. */
export function profileWith(changes: Partial<MonitorB8SetupProfile> = {}): MonitorB8SetupProfile {
  return withStartMode("instant", { ...monitorB8FactoryProfile, ...changes });
}

const rigs: MachineRig[] = [];

/** Stops every rig of the test; call from `afterEach`. */
export function stopMonitoringRigs(): void {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
}

/**
 * A device on the normal screen with the instant start at time 0, with a patient that the server
 * has given to it before the switch-on.
 *
 * @param patient - The patient; every sensor attached by default; `"none"` for no snapshot yet.
 * @param setup - The profile; the factory profile with the instant start by default.
 * @returns The rig.
 */
export function startMonitored(
  patient: PatientSnapshot | "none" = monitoredPatient(),
  setup: MonitorB8SetupProfile = profileWith(),
): MachineRig {
  const rig = createRig({ setup });
  rigs.push(rig);
  if (patient !== "none") {
    rig.send({ type: "patient.updated", snapshot: patient });
  }
  rig.send({ type: "press.power" });
  rig.take();
  return rig;
}

/** Gives the machine a new patient snapshot. */
export function setPatient(rig: MachineRig, snapshot: PatientSnapshot): void {
  rig.send({ type: "patient.updated", snapshot });
}

/** What the channels show now. */
export function viewOf(rig: MachineRig): MonitorView {
  return monitorViewOf(rig.snapshot().context);
}

/** A QRS of the server rhythm at the time of the clock. */
export function qrsNow(rig: MachineRig): void {
  rig.send({ type: "patient.qrs", at: rig.clock.now() });
}

/**
 * One QRS per `intervalMs` from the clock time now for `count` beats; the clock moves to each
 * beat before it is sent.
 */
export function beats(rig: MachineRig, count: number, intervalMs = 1000): void {
  for (let index = 0; index < count; index += 1) {
    rig.advance(intervalMs);
    qrsNow(rig);
  }
}

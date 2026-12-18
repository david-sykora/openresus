import { alarmPresentationOf } from "./alarm-view.js";
import { createRunningRig } from "./machine-rig.test-support.js";
import { showPatient, sensorPatient } from "./monitoring.test-support.js";

import type { AlarmId } from "../alarm/alarm-catalogue.js";
import type { PresentedAlarm, AlarmPresentation } from "../alarm/alarm-presentation.js";
import type { MachineRig, RigOptions } from "./machine-rig.test-support.js";

/** The alarms the device presents now. */
export function presentationOf(rig: MachineRig): AlarmPresentation {
  return alarmPresentationOf(rig.snapshot(), rig.clock.now());
}

/** One alarm of the presentation now. */
export function alarmOf(rig: MachineRig, id: AlarmId): PresentedAlarm | undefined {
  return presentationOf(rig).alarms.find((entry) => entry.id === id);
}

/** The ids of the alarms the device presents now, in rank order. */
export function alarmIdsOf(rig: MachineRig): readonly string[] {
  return presentationOf(rig).alarms.map((entry) => entry.id);
}

/**
 * Sends QRS complexes at an interval, letting the clock run in steps of 8 ms, until the displayed HR
 * is `target`; the clock stands in the frame in which the HR changed.
 *
 * @returns The HR at the end.
 */
export function beatsUntilHr(
  rig: MachineRig,
  intervalMs: number,
  target: number,
): number | undefined {
  const step = 4;
  for (let tick = 0; tick < 20_000; tick += 1) {
    rig.advance(step);
    if (((tick + 1) * step) % intervalMs === 0) {
      rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
    }
    if (rig.snapshot().context.monitoring.ecg.hr === target) {
      return target;
    }
  }
  return rig.snapshot().context.monitoring.ecg.hr;
}

/**
 * A running device in a mode with a cabled patient who has the SpO2 probe and the CO2 line on and
 * a steady 120 bpm (500 ms beats) that 04 displays: no alarm holds.
 */
export function quietRig(
  position: "monitor" | "manual" | "pacer" | "aed" = "monitor",
  options: RigOptions = {},
): MachineRig {
  const rig = createRunningRig(position, options);
  showPatient(rig, sensorPatient());
  for (let beat = 0; beat < 40; beat += 1) {
    rig.advance(500);
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
  }
  return rig;
}

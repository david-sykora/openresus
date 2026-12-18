import { instanceOf } from "@openresus/device-sdk/alarms";
import type { AlarmInstance } from "@openresus/device-sdk/alarms";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { alarmSignalsFor, iconSlotFor, windowAlarmsFor } from "../machine/alarm-selectors.js";
import {
  profileWith,
  qrsNow,
  setPatient,
  startMonitored,
} from "../machine/monitoring-rig.test-support.js";
import { alarmListOf } from "../machine/selectors.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { AlarmId } from "./alarm-catalogue.js";
import type { IconSlotModel } from "./alarm-display.js";
import type { RankedAlarm } from "./alarm-list.js";
import type { AlarmSignals } from "./alarm-signals.js";
import type { WindowAlarms } from "./alarm-window-signals.js";
import type { AudioState } from "./audio-state.js";

/** One second in milliseconds, for readable times. */
export const SECOND = 1000;

/** The profile with the instant start and changes of the alarm settings. */
export function alarmProfile(
  alarms: Partial<MonitorB8SetupProfile["alarms"]> = {},
): MonitorB8SetupProfile {
  return profileWith({ alarms: { ...monitorB8FactoryProfile.alarms, ...alarms } });
}

/** A device on the normal screen at time 0 with every sensor attached and the factory alarm settings. */
export function startAlarmRig(
  patient: PatientSnapshot = monitoredPatient(),
  setup: MonitorB8SetupProfile = alarmProfile(),
): MachineRig {
  return startMonitored(patient, setup);
}

/** Gives the machine a patient with changes; every sensor stays attached. */
export function setMonitored(rig: MachineRig, overrides: PatientOverrides): void {
  setPatient(rig, monitoredPatient(overrides));
}

/**
 * Lets time pass as a steady rhythm: one QRS every `60000 / bpm` ms for `count` beats, the alarms
 * evaluated at each (the first QRS comes one interval after now).
 *
 * @param rig - The rig.
 * @param count - How many QRS complexes.
 * @param bpm - The rate; the intervals are whole milliseconds.
 */
export function runBeats(rig: MachineRig, count: number, bpm: number): void {
  const intervalMs = Math.round(60_000 / bpm);
  for (let index = 0; index < count; index += 1) {
    rig.advance(intervalMs);
    qrsNow(rig);
  }
}

/** The ranked alarms that are not pending. */
export function listed(rig: MachineRig): readonly RankedAlarm[] {
  return alarmListOf(rig.snapshot());
}

/** The ids of the ranked alarms, in rank order. */
export function listedIds(rig: MachineRig): readonly AlarmId[] {
  return listed(rig).map((alarm) => alarm.id);
}

/** The instance of an alarm, also while it is pending. */
export function instanceNow(rig: MachineRig, id: AlarmId): AlarmInstance | undefined {
  return instanceOf(rig.snapshot().context.alarms.set, id);
}

/** A release on the audio pause key (B8-ALM-120 to B8-ALM-127). */
export function pressPauseKey(rig: MachineRig): void {
  rig.send({ type: "audio.pauseKey" });
}

/** The status of an alarm, `undefined` while it is inactive. */
export function statusNow(rig: MachineRig, id: AlarmId): string | undefined {
  return instanceNow(rig, id)?.status;
}

/** The alarm signals as the screen reads them now. */
export function signalsNow(rig: MachineRig): AlarmSignals {
  return alarmSignalsFor(rig.snapshot(), rig.clock.now());
}

/** The icon slot as the screen reads it now. */
export function slotNow(rig: MachineRig): IconSlotModel {
  return iconSlotFor(rig.snapshot(), rig.clock.now());
}

/** The alarm boxes of the windows as the screen reads them now. */
export function boxesNow(rig: MachineRig): WindowAlarms {
  return windowAlarmsFor(rig.snapshot(), rig.clock.now());
}

/** The sound state of the alarms. */
export function audioNow(rig: MachineRig): AudioState {
  return rig.snapshot().context.alarms.audio;
}

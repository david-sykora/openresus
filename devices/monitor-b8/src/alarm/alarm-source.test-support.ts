import { instanceOf } from "@openresus/device-sdk/alarms";
import type { AlarmInstance } from "@openresus/device-sdk/alarms";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { freshCo2 } from "../monitoring/co2-channel.js";
import { FRESH_ECG } from "../monitoring/ecg-channel.js";
import { IDLE_MONITORING } from "../monitoring/monitoring-state.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { FRESH_SPO2 } from "../monitoring/spo2-channel.js";
import { FRESH_TEMPERATURE } from "../monitoring/temperature-channel.js";
import { FRESH_NIBP } from "../nibp/nibp-model.js";
import { evaluateDeviceAlarms, IDLE_ALARMS } from "./alarm-model.js";

import type { Co2Channel } from "../monitoring/co2-channel.js";
import type { EcgChannel } from "../monitoring/ecg-channel.js";
import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { Spo2Channel } from "../monitoring/spo2-channel.js";
import type { TemperatureChannel } from "../monitoring/temperature-channel.js";
import type { NibpState } from "../nibp/nibp-model.js";
import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmSource } from "./alarm-facts.js";
import type { AlarmsState } from "./alarm-model.js";

/** The time at which {@link armedAlarms} counts as armed in every group: more than 60 s after time 0. */
export const ARMED_AT = 100_000;

/** The parts of an alarm source that a test changes; everything else is a healthy, armed patient. */
export interface SourceParts {
  readonly ecg?: Partial<EcgChannel>;
  readonly spo2?: Partial<Spo2Channel>;
  readonly co2?: Partial<Co2Channel>;
  readonly temperature?: Partial<TemperatureChannel>;
  readonly nibp?: Partial<NibpState>;
  readonly patient?: PatientOverrides;
  readonly settings?: MonitorB8SetupProfile;
  readonly apneaAlarmOn?: boolean;
}

/** The factory profile with changes of the alarm settings. */
export function alarmSettings(
  alarms: Partial<MonitorB8SetupProfile["alarms"]> = {},
): MonitorB8SetupProfile {
  return { ...monitorB8FactoryProfile, alarms: { ...monitorB8FactoryProfile.alarms, ...alarms } };
}

/**
 * The channels of a healthy patient with every sensor on and the measurements established: HR 80,
 * SpO2 97 with a PR of 80, EtCO2 38 and RR 14 with the CO2 alarms armed, T1 36.8, and the NIBP 120/80
 * (mean 93) after a measurement. With the factory limits no alarm holds.
 *
 * @param parts - What to change.
 * @returns The source.
 */
export function sourceOf(parts: SourceParts = {}): AlarmSource {
  return {
    settings: parts.settings ?? monitorB8FactoryProfile,
    apneaAlarmOn: parts.apneaAlarmOn ?? true,
    monitoring: {
      ...IDLE_MONITORING,
      running: true,
      ecg: { ...FRESH_ECG, armed: true, shown: "II", validSince: 0, hr: 80, ...parts.ecg },
      spo2: {
        ...FRESH_SPO2,
        probeOnAt: 0,
        seen: true,
        values: { spo2: 97, pr: 80 },
        signal: { perfusionIndex: 4, motion: false, pulsePresent: true },
        ...parts.spo2,
      },
      co2: {
        ...freshCo2(0),
        lineOnAt: 0,
        seen: true,
        values: { etco2: 38, fi: 0, rr: 14 },
        armingFrom: 0,
        ...parts.co2,
      },
      temperature: {
        ...FRESH_TEMPERATURE,
        probeOnAt: 0,
        seen: true,
        value: 36.8,
        ...parts.temperature,
      },
    },
    nibp: {
      ...FRESH_NIBP,
      started: true,
      dashes: false,
      lastResult: { systolic: 120, diastolic: 80, mean: 93, atMs: 50_000, mode: "manual" },
      ...parts.nibp,
    },
    patient: monitoredPatient(parts.patient),
  };
}

/** Alarms that run with every arming criterion met since time 0 (the CO2 one comes from the source). */
export function armedAlarms(): AlarmsState {
  return {
    ...IDLE_ALARMS,
    running: true,
    arming: { ecgValidSince: 0, ecgSeenValid: true, spo2ShownSince: 0 },
  };
}

/**
 * Evaluates the alarms of a source at a time.
 *
 * @param parts - What to change in the healthy patient.
 * @param previous - The alarms before; armed in every group by default.
 * @param nowMs - The time; {@link ARMED_AT} by default.
 * @returns The new alarms.
 */
export function evaluated(
  parts: SourceParts = {},
  previous: AlarmsState = armedAlarms(),
  nowMs: number = ARMED_AT,
): AlarmsState {
  return evaluateDeviceAlarms(previous, sourceOf(parts), nowMs);
}

/** The instance of an alarm in the state, also while it is pending. */
export function instanceIn(state: AlarmsState, id: AlarmId): AlarmInstance | undefined {
  return instanceOf(state.set, id);
}

/** The ids of the alarms that are not inactive, in the order of evaluation. */
export function idsIn(state: AlarmsState): readonly string[] {
  return state.set.instances.map((instance) => instance.id);
}

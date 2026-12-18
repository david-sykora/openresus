import type { MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { advanceCo2, co2Deadline, freshCo2, onBreathEnd } from "./co2-channel.js";
import { advanceEcg, ecgDeadline, FRESH_ECG, onQrs } from "./ecg-channel.js";
import { observationOf } from "./observation.js";
import { advanceSpo2, FRESH_SPO2, spo2Deadline } from "./spo2-channel.js";
import {
  advanceTemperature,
  FRESH_TEMPERATURE,
  temperatureDeadline,
} from "./temperature-channel.js";

import type { BreathValues, Co2Channel } from "./co2-channel.js";
import type { EcgChannel } from "./ecg-channel.js";
import type { Spo2Channel } from "./spo2-channel.js";
import type { TemperatureChannel } from "./temperature-channel.js";

/** Everything the monitoring channels remember (04); it starts fresh at every switch-on (B8-PWR-006). */
export interface MonitoringState {
  /** The channels run: the normal screen shows. */
  readonly running: boolean;
  /** The clock time of the last look; the views are a pure function of the state and this time (B8-MSG-010). */
  readonly at: number;
  readonly ecg: EcgChannel;
  readonly spo2: Spo2Channel;
  readonly co2: Co2Channel;
  readonly temperature: TemperatureChannel;
}

/** The channels while the monitor is off, in standby or starting: nothing runs. */
export const IDLE_MONITORING: MonitoringState = {
  running: false,
  at: 0,
  ecg: FRESH_ECG,
  spo2: FRESH_SPO2,
  co2: freshCo2(0),
  temperature: FRESH_TEMPERATURE,
};

/**
 * Brings every channel up to date with the patient, the settings and the time. The pulse rate of
 * the SpO2 channel goes to the ECG channel first, because `AUTO` takes it over (B8-ECG-024).
 *
 * @param state - The channels.
 * @param patient - The latest patient snapshot, or `undefined` before the first one.
 * @param settings - The settings in force.
 * @param nowMs - The time of the clock.
 * @returns The new channels; idle channels stay idle.
 */
export function observe(
  state: MonitoringState,
  patient: PatientSnapshot | undefined,
  settings: MonitorB8SetupProfile,
  nowMs: number,
): MonitoringState {
  if (!state.running) {
    return state;
  }
  const seen = observationOf(patient, settings);
  const spo2 = advanceSpo2(state.spo2, seen.spo2, nowMs);
  return {
    running: true,
    at: nowMs,
    spo2,
    ecg: advanceEcg(
      state.ecg,
      {
        leads: seen.leads,
        ecg1Lead: seen.ecg1Lead,
        pulseRateShown: spo2.values.pr !== undefined,
      },
      nowMs,
    ),
    co2: advanceCo2(state.co2, seen.co2, nowMs),
    temperature: advanceTemperature(state.temperature, seen.temperature, nowMs),
  };
}

/**
 * The channels when the normal screen appears: fresh channels that look at the patient (B8-CO2-001,
 * B8-SPO-003: a probe that is on at the switch-on counts as put on then).
 *
 * @param patient - The latest patient snapshot, or `undefined` before the first one.
 * @param settings - The settings in force.
 * @param nowMs - The time of the clock.
 * @returns The channels.
 */
export function startMonitoring(
  patient: PatientSnapshot | undefined,
  settings: MonitorB8SetupProfile,
  nowMs: number,
): MonitoringState {
  return observe(
    {
      running: true,
      at: nowMs,
      ecg: FRESH_ECG,
      spo2: FRESH_SPO2,
      co2: freshCo2(nowMs),
      temperature: FRESH_TEMPERATURE,
    },
    patient,
    settings,
    nowMs,
  );
}

/**
 * A QRS of the server rhythm reaches the ECG channel (B8-ECG-021).
 *
 * @param state - The channels.
 * @param atMs - The time of the QRS onset.
 * @returns The new channels.
 */
export function withQrs(state: MonitoringState, atMs: number): MonitoringState {
  return state.running ? { ...state, ecg: onQrs(state.ecg, atMs) } : state;
}

/**
 * The end of a breath reaches the CO2 channel (B8-CO2-003, B8-CO2-004).
 *
 * @param state - The channels.
 * @param breath - The values of the breath.
 * @param nowMs - The time of the clock.
 * @returns The new channels.
 */
export function withBreath(
  state: MonitoringState,
  breath: BreathValues,
  nowMs: number,
): MonitoringState {
  return state.running ? { ...state, co2: onBreathEnd(state.co2, breath, nowMs) } : state;
}

/**
 * The next time any channel changes by itself.
 *
 * @param state - The channels.
 * @param settings - The settings in force.
 * @param nowMs - The time of the clock.
 * @returns A time in milliseconds, or `undefined` when nothing is due.
 */
export function monitoringDeadline(
  state: MonitoringState,
  settings: MonitorB8SetupProfile,
  nowMs: number,
): number | undefined {
  if (!state.running) {
    return undefined;
  }
  const times = [
    ecgDeadline(state.ecg),
    spo2Deadline(state.spo2, nowMs),
    co2Deadline(state.co2, settings.alarms.apneaLimitS, nowMs),
    temperatureDeadline(state.temperature),
  ].filter((time): time is number => time !== undefined);
  return times.length === 0 ? undefined : Math.min(...times);
}

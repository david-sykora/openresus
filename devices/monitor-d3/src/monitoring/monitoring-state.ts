import {
  advanceCo2,
  co2Deadline,
  freshCo2,
  IDLE_CO2,
  onBreathEnd as co2BreathEnd,
} from "./co2-channel.js";
import { co2LookOf } from "./co2-look.js";
import { advanceEcg, ecgDeadline, FRESH_ECG, onQrs, relearn } from "./ecg-channel.js";
import { advanceSpo2, FRESH_SPO2, onPulse, spo2Deadline, spo2LookOf } from "./spo2-channel.js";

import type { BreathValues, Co2Channel } from "./co2-channel.js";
import type { Co2Settings } from "./co2-settings.js";
import type { EcgChannel, EcgLook } from "./ecg-channel.js";
import type { Spo2Channel } from "./spo2-channel.js";
import type { Spo2Settings } from "./spo2-settings.js";

/** Everything the monitoring channels remember (04); it starts fresh at every switch-on. */
export interface MonitoringState {
  /** The channels run: the main screen shows. */
  readonly running: boolean;
  readonly ecg: EcgChannel;
  readonly spo2: Spo2Channel;
  readonly co2: Co2Channel;
}

/** What the channels read: the ECG look and the SpO2 and CO2 settings in force (D3-PWR-091). */
export interface MonitoringLook extends EcgLook {
  readonly spo2: Spo2Settings;
  readonly co2: Co2Settings;
}

/** The channels while the device is off, starting or switching off: nothing runs. */
export const IDLE_MONITORING: MonitoringState = {
  running: false,
  ecg: FRESH_ECG,
  spo2: FRESH_SPO2,
  co2: IDLE_CO2,
};

/**
 * Brings every channel up to date with the patient, the settings and the time.
 *
 * @param state - The channels.
 * @param look - What the channels read.
 * @param nowMs - The time of the clock.
 * @returns The new channels; idle channels stay idle.
 */
export function observe(
  state: MonitoringState,
  look: MonitoringLook,
  nowMs: number,
): MonitoringState {
  if (!state.running) {
    return state;
  }
  return {
    running: true,
    ecg: advanceEcg(state.ecg, look, nowMs),
    spo2: advanceSpo2(state.spo2, spo2LookOf(look.patient), look.spo2, nowMs),
    co2: advanceCo2(state.co2, co2LookOf(look.patient), look.co2, nowMs),
  };
}

/**
 * The channels when the main screen appears: fresh channels that look at the patient (D3-ECG-050:
 * the source becoming valid starts a relearn, the first time too). The CO2 module started with the
 * switch-on (D3-CO2-002, OQ-2432): its 20 s count from `poweredAtMs`, with the sampling line it
 * finds attached already (an attach during the start-up adds no zeroing).
 *
 * @param look - What the channels read.
 * @param nowMs - The time of the clock.
 * @param poweredAtMs - The time of the switch-on turn or restart that brought the device up.
 * @returns The running channels.
 */
export function startMonitoring(
  look: MonitoringLook,
  nowMs: number,
  poweredAtMs: number,
): MonitoringState {
  return observe(
    {
      running: true,
      ecg: FRESH_ECG,
      spo2: FRESH_SPO2,
      co2: {
        ...freshCo2(poweredAtMs, look.co2.operatingMode === "standby"),
        lineOn: co2LookOf(look.patient).lineOn,
      },
    },
    look,
    nowMs,
  );
}

/** The channels after a QRS and whether the QRS drives the HR. */
export interface MonitoringQrs {
  readonly state: MonitoringState;
  readonly drives: boolean;
}

/**
 * A QRS of the server rhythm reaches the ECG channel (D3-ECG-041).
 *
 * @param state - The channels.
 * @param atMs - The time of the QRS onset.
 * @param nowMs - The time of the clock.
 * @returns The new channels and whether the QRS drives the HR.
 */
export function withQrs(state: MonitoringState, atMs: number, nowMs: number): MonitoringQrs {
  if (!state.running) {
    return { state, drives: false };
  }
  const result = onQrs(state.ecg, atMs, nowMs);
  return { state: { ...state, ecg: result.state }, drives: result.drives };
}

/**
 * A pleth pulse reaches the SpO2 channel (D3-SPO-011, D3-SPO-012): the perfusion bar is redrawn.
 *
 * @param state - The channels.
 * @param look - What the channels read.
 * @returns The new channels.
 */
export function withPulse(state: MonitoringState, look: MonitoringLook): MonitoringState {
  return state.running ? { ...state, spo2: onPulse(state.spo2, spo2LookOf(look.patient)) } : state;
}

/**
 * The end of a breath reaches the CO2 channel (D3-CO2-004).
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
  return state.running ? { ...state, co2: co2BreathEnd(state.co2, breath, nowMs) } : state;
}

/**
 * A relearn from a trigger outside the channel: `Relearn Arrh.` and a delivered shock (EC07).
 *
 * @param state - The channels.
 * @param nowMs - The time of the trigger.
 * @returns The new channels.
 */
export function relearnNow(state: MonitoringState, nowMs: number): MonitoringState {
  return state.running ? { ...state, ecg: relearn(state.ecg, nowMs, false) } : state;
}

/**
 * The next time any channel changes by itself.
 *
 * @param state - The channels.
 * @param nowMs - The time of the clock.
 * @returns A time in milliseconds, or `undefined` when nothing is due.
 */
export function monitoringDeadline(state: MonitoringState, nowMs: number): number | undefined {
  if (!state.running) {
    return undefined;
  }
  const times = [
    ecgDeadline(state.ecg, nowMs),
    spo2Deadline(state.spo2, nowMs),
    co2Deadline(state.co2, nowMs),
  ].filter((time): time is number => time !== undefined);
  return times.length === 0 ? undefined : Math.min(...times);
}

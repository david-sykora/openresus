import type { MonitorD3Mode } from "@openresus/protocol";

import type { AlarmSettings } from "../alarm/alarm-settings.js";
import type { EcgSettings } from "./ecg-settings.js";

/** The id of the QRS tone (D3-ECG-071, D3-SND-014). */
export const QRS_TONE_ID = "tone-qrs";

/** The id of the pulse tone (D3-ECG-072, D3-SND-015). */
export const PULSE_TONE_ID = "tone-pulse";

/** A pleth pulse reaches the sensor this long after the QRS onset of its beat, in milliseconds (the delay of the waveform engine, OQ-2431). */
export const PULSE_DELAY_MS = 200;

/**
 * Whether the HR alarm is on, and the PR alarm: the alarm switches that choose the beat tone
 * (D3-ECG-071).
 */
export interface AlarmSwitches {
  readonly hr: boolean;
  readonly pr: boolean;
}

/**
 * The alarm switches in force (OQ-2428): the `On/Off` of the HR and the PR row of the session alarm
 * settings.
 *
 * @param alarms - The alarm settings in force.
 * @returns The switches.
 */
export function alarmSwitchesOf(alarms: AlarmSettings): AlarmSwitches {
  return { hr: alarms.rows.hr.enabled, pr: alarms.rows.pr.enabled };
}

/**
 * The volume at which `tone-qrs` plays for a QRS that drives the HR (D3-ECG-070, D3-ECG-071,
 * D3-ECG-074): once per QRS while `QRS Volume` is above 0 and either the HR alarm is on or the HR
 * and PR alarms are both off; never in AED mode. Its pitch is fixed whatever the SpO2 (D3-ECG-073,
 * D3-SND-014); the pulse tone has the pitch of the SpO2 (D3-SND-015, OQ-2431).
 *
 * @param drives - The QRS drives the HR (ECG1 is valid).
 * @param mode - The mode of the device.
 * @param settings - The ECG settings in force.
 * @param alarms - The alarm switches.
 * @returns The volume step to play at, or `undefined` for no tone.
 */
export function qrsToneVolumeOf(
  drives: boolean,
  mode: MonitorD3Mode,
  settings: EcgSettings,
  alarms: AlarmSwitches,
): number | undefined {
  const allowed = alarms.hr || !alarms.pr;
  return drives && mode !== "aed" && settings.qrsVolume > 0 && allowed
    ? settings.qrsVolume
    : undefined;
}

/**
 * The volume at which `tone-pulse` plays for a pleth pulse (D3-ECG-070, D3-ECG-072, D3-ECG-074): once
 * per pulse while `QRS Volume` is above 0, the PR alarm is on, the HR alarm is off and SpO2 has a
 * value; with both alarms on only `tone-qrs` sounds; never in AED mode.
 *
 * @param spo2 - The displayed SpO2, or `undefined` for no value.
 * @param mode - The mode of the device.
 * @param settings - The ECG settings in force.
 * @param alarms - The alarm switches.
 * @returns The volume step to play at, or `undefined` for no tone.
 */
export function pulseToneVolumeOf(
  spo2: number | undefined,
  mode: MonitorD3Mode,
  settings: EcgSettings,
  alarms: AlarmSwitches,
): number | undefined {
  const allowed = alarms.pr && !alarms.hr;
  return spo2 !== undefined && mode !== "aed" && settings.qrsVolume > 0 && allowed
    ? settings.qrsVolume
    : undefined;
}

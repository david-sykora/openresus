import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { initialAlarmSettings } from "../alarm/alarm-settings.js";
import { initialCo2Settings } from "../monitoring/co2-settings.js";
import { initialEcgSettings } from "../monitoring/ecg-settings.js";
import { initialSpo2Settings } from "../monitoring/spo2-settings.js";
import { initialNibpSettings } from "../nibp/nibp-settings.js";

import type { AlarmSettings } from "../alarm/alarm-settings.js";
import type { Co2Settings } from "../monitoring/co2-settings.js";
import type { EcgSettings } from "../monitoring/ecg-settings.js";
import type { Spo2Settings } from "../monitoring/spo2-settings.js";
import type { NibpSettings } from "../nibp/nibp-settings.js";
import type { VolumeLevel } from "../sound/gain.js";

/** The patient category (D3-PWR-080): `adult` is shown `Adu`, `pediatric` `Ped`. */
export type PatientCategory = MonitorD3SetupProfile["general"]["patientCategory"];

/**
 * Everything the trainee changes on the device (D3-PWR-091, D3-SET-003): one object, replaced as a
 * whole through `trainee.settingsChanged`, never written to the profile.
 */
export interface TraineeSettings {
  /** The patient category in force (D3-PWR-080 to D3-PWR-083). */
  readonly category: PatientCategory;
  /** Whether the high-contrast palette is on (D3-PWR-092). */
  readonly highContrast: boolean;
  /** The brightness, 1 to 10 (D3-SET-021). */
  readonly brightness: number;
  /** The key volume, 0 to 10: the gain of `tone-key` and `tone-nibp-done` (D3-SET-300, D3-CTL-025). */
  readonly keyVolume: number;
  /** The voice volume of the AED mode: `aed.voiceVolume` at every switch-on, stepped by the voice-volume key, kept across mode changes (D3-AED-093, D3-AED-094). */
  readonly voiceVolume: VolumeLevel;
  /** The ECG source, leads, gains, filter, sweep, volume and arrhythmia settings (D3-SET-100 to D3-SET-116). */
  readonly ecg: EcgSettings;
  /** The pleth sweep, the sensitivity and `NIBP Simul` (D3-SET-130 to D3-SET-132). */
  readonly spo2: Spo2Settings;
  /** The capnogram sweep, scale, apnea time, wave type and `Operating Mode` (D3-SET-151 to D3-SET-155, D3-CO2-015). */
  readonly co2: Co2Settings;
  /** `Interval` and `Initial Pressure` of `NIBP Setup` (D3-SET-140, D3-NBP-030, D3-NBP-031). */
  readonly nibp: NibpSettings;
  /** The alarm settings in force: the rows, limits, session volume and lead-off levels (D3-ALM-010, D3-ALM-150, D3-ALM-212). */
  readonly alarms: AlarmSettings;
}

/**
 * The trainee settings at a switch-on: the profile in force gives the category, the high-contrast
 * mode and the brightness (D3-PWR-080, D3-PWR-092, D3-SET-021).
 *
 * @param profile - The setup profile in force.
 * @returns The fresh settings.
 */
export function initialTraineeSettings(profile: MonitorD3SetupProfile): TraineeSettings {
  return {
    category: profile.general.patientCategory,
    highContrast: profile.display.highContrast,
    brightness: profile.display.brightness,
    keyVolume: profile.sounds.keyVolume,
    voiceVolume: profile.aed.voiceVolume,
    ecg: initialEcgSettings(profile),
    spo2: initialSpo2Settings(profile),
    co2: initialCo2Settings(profile),
    nibp: initialNibpSettings(profile),
    alarms: initialAlarmSettings(profile.alarms),
  };
}

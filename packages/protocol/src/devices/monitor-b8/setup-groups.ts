import { z } from "zod";

import {
  B8_BEAT_SOURCES,
  B8_CO2_SCALES_MAX_MMHG,
  B8_CO2_SWEEP_SPEEDS_MM_PER_S,
  B8_ECG_LEADS,
  B8_ECG_SIZES,
  B8_HEMO_SWEEP_SPEEDS_MM_PER_S,
  B8_LANGUAGES,
  B8_MAX_PROFILE_NAME_CHARS,
  B8_NIBP_CYCLE_TIMES_MIN,
  B8_NIBP_DISPLAY_FORMATS,
  B8_PRIMARY_HR_SOURCES,
  B8_SPO2_AVERAGINGS_S,
  B8_SPO2_SIZES,
  B8_START_MODES,
  B8_TEMPERATURE_LABELS,
  B8_VARIABLE_BEAT_TONE_SOURCES,
  B8AudibleVolumeSchema,
  B8VolumeSchema,
  steppedInt,
} from "./setup-values.js";

/** General settings (B8-SET-010, B8-SET-011). */
export const GeneralSetupSchema = z.strictObject({
  /** Language of the device screen: the locales that have a catalogue. */
  language: z.enum(B8_LANGUAGES),
  /** The profile name shown in the information area, 1 to 16 characters; setup data, not translated. */
  profileName: z.string().min(1).max(B8_MAX_PROFILE_NAME_CHARS),
});

/** ECG settings (B8-SET-100 to B8-SET-107). */
export const EcgSetupSchema = z.strictObject({
  /** The lead of ECG row 1. */
  ecg1Lead: z.enum(B8_ECG_LEADS),
  /** The lead of ECG row 2. */
  ecg2Lead: z.enum(B8_ECG_LEADS),
  /** The lead of ECG row 3. */
  ecg3Lead: z.enum(B8_ECG_LEADS),
  /** The size of every ECG row. */
  size: z.enum(B8_ECG_SIZES),
  /** Sweep speed of the ECG rows and the pleth in mm per second. */
  hemoSweepSpeedMmPerS: z.literal(B8_HEMO_SWEEP_SPEEDS_MM_PER_S),
  /** Volume of the beat tone, 0 (off) to 10. */
  beatVolume: B8VolumeSchema,
  /** Which source plays the beat tone. */
  beatSource: z.enum(B8_BEAT_SOURCES),
  /** Which source gives the primary heart rate. */
  primaryHrSource: z.enum(B8_PRIMARY_HR_SOURCES),
});

/** SpO2 settings (B8-SET-110 to B8-SET-113). */
export const Spo2SetupSchema = z.strictObject({
  /** The size of the pleth. */
  size: z.enum(B8_SPO2_SIZES),
  /** Whether the pulse rate is shown below the SpO2 value. */
  showPulseRate: z.boolean(),
  /** Averaging time in seconds. */
  averagingS: z.literal(B8_SPO2_AVERAGINGS_S),
  /** Whether the pitch of the beat tone follows SpO2. */
  variableBeatToneSource: z.enum(B8_VARIABLE_BEAT_TONE_SOURCES),
});

/** NIBP settings (B8-SET-120 to B8-SET-125). */
export const NibpSetupSchema = z.strictObject({
  /** Cycle time of NIBP Auto in minutes. */
  cycleTimeMin: z.literal(B8_NIBP_CYCLE_TIMES_MIN),
  /** Volume of the tone that plays when a result is available, 0 (off) to 10. */
  completedVolume: B8VolumeSchema,
  /** The order of the values in the NIBP window. */
  displayFormat: z.enum(B8_NIBP_DISPLAY_FORMATS),
  /** The cuff size; only the adult cuff is modelled (MD-7). */
  cuffSize: z.literal("adult"),
  /** Whether the initial inflation pressure follows the cuff size. */
  autoInitialInflate: z.boolean(),
  /** The initial inflation pressure in mmHg, 100 to 250 in steps of 5. */
  initPressureMmHg: steppedInt(100, 250, 5),
});

/** CO2 settings (B8-SET-130, B8-SET-131). */
export const Co2SetupSchema = z.strictObject({
  /** Upper end of the CO2 scale in mmHg. */
  scaleMaxMmHg: z.literal(B8_CO2_SCALES_MAX_MMHG),
  /** Sweep speed of the CO2 waveform in mm per second. */
  sweepSpeedMmPerS: z.literal(B8_CO2_SWEEP_SPEEDS_MM_PER_S),
});

/** Temperature settings (B8-SET-140, B8-SET-141). */
export const TemperatureSetupSchema = z.strictObject({
  /** Whether the temperature is measured. */
  measurement: z.boolean(),
  /** The label of the temperature window. */
  label: z.enum(B8_TEMPERATURE_LABELS),
});

/** Sound settings (B8-SET-300, B8-SET-301, B8-SET-303; B8-SET-302 is retired). */
export const SoundsSetupSchema = z.strictObject({
  /** Volume of the touch tone, 0 (off) to 10. */
  touchVolume: B8VolumeSchema,
  /** The alarm tone set; only the `legacy` set is modelled (OQ-1340). */
  alarmToneSet: z.literal("legacy"),
  /** Volume of the reminder tone, 1 to 10. */
  reminderVolume: B8AudibleVolumeSchema,
});

/** 12-lead settings (B8-SET-350). */
export const TwelveLeadSetupSchema = z.strictObject({
  /** Whether sex and age are mandatory before `12 Lead Now`. */
  patientDataRequired: z.boolean(),
});

/** Simulation settings, instructor side, applied at once (B8-SET-020, B8-SET-021). */
export const SimulationSetupSchema = z.strictObject({
  /** Whether mains power is present; an instructor `mains` condition overrides it. */
  mains: z.boolean(),
  /** How the monitor starts: with the black phase and the welcome screen, or at once. */
  startMode: z.enum(B8_START_MODES),
});

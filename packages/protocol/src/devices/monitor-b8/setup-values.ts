import { z } from "zod";

/**
 * Value lists and shared value schemas of the MonitorB8 setup profile (03-power-and-setup,
 * "Setup profile", and the configuration tables of 04, 05, 10 and 12). Choices are closed
 * unions: a value outside its list is rejected.
 */

/** Languages of the device screen: the locales that have a catalogue (B8-SET-010). */
export const B8_LANGUAGES = ["en", "cs", "uk"] as const;

/** The leads an ECG row can show (B8-SET-100 to B8-SET-102). */
export const B8_ECG_LEADS = [
  "I",
  "II",
  "III",
  "aVR",
  "aVL",
  "aVF",
  "V1",
  "V2",
  "V3",
  "V4",
  "V5",
  "V6",
] as const;

/** The sizes of the ECG rows (B8-SET-103). */
export const B8_ECG_SIZES = ["0.5x", "1x", "2x", "4x"] as const;

/** Sweep speeds of the ECG rows and the pleth in mm per second (B8-SET-104). */
export const B8_HEMO_SWEEP_SPEEDS_MM_PER_S = [6.25, 12.5, 25, 50] as const;

/** The sources of the beat tone (B8-SET-106). */
export const B8_BEAT_SOURCES = ["primaryHr", "ecg", "pleth"] as const;

/** The sources of the primary heart rate (B8-SET-107). */
export const B8_PRIMARY_HR_SOURCES = ["auto", "ecg", "pleth"] as const;

/** The sizes of the pleth (B8-SET-110). */
export const B8_SPO2_SIZES = ["1x", "2x", "4x", "8x"] as const;

/** Averaging times of the pulse oximetry in seconds (B8-SET-112). */
export const B8_SPO2_AVERAGINGS_S = [2, 4, 8, 10, 12, 14, 16] as const;

/** The sources of the variable beat tone (B8-SET-113). */
export const B8_VARIABLE_BEAT_TONE_SOURCES = ["spo2", "off"] as const;

/** NIBP cycle times in minutes (B8-SET-120); the status reports the same list. */
export const B8_NIBP_CYCLE_TIMES_MIN = [1, 2, 2.5, 3, 4, 5, 10, 15, 20, 30, 60, 120, 240] as const;

/** The display formats of the NIBP window (B8-SET-122). */
export const B8_NIBP_DISPLAY_FORMATS = ["sysDiaMean", "meanSysDia"] as const;

/** Upper ends of the CO2 scale in mmHg (B8-SET-130). */
export const B8_CO2_SCALES_MAX_MMHG = [50, 75, 100] as const;

/** Sweep speeds of the CO2 waveform in mm per second (B8-SET-131). */
export const B8_CO2_SWEEP_SPEEDS_MM_PER_S = [0.625, 6.25, 12.5, 25, 50] as const;

/** The labels of the temperature window (B8-SET-141). */
export const B8_TEMPERATURE_LABELS = [
  "T1",
  "Eso",
  "Naso",
  "Tymp",
  "Rect",
  "Axil",
  "Skin",
  "AirW",
  "Room",
  "Myo",
  "Core",
  "Surf",
  "Blad",
] as const;

/** Start modes of the monitor (B8-SET-021). */
export const B8_START_MODES = ["realistic", "instant"] as const;

/** Longest profile name in characters (B8-SET-011). */
export const B8_MAX_PROFILE_NAME_CHARS = 16;

/** Highest volume of a tone (B8-SET-105, B8-SET-121, B8-SET-300). */
export const B8_MAX_VOLUME = 10;

/** Tolerance when a decimal step is counted with floating point numbers. */
const STEP_TOLERANCE = 1e-9;

/** A volume from 0 (silent) to 10 (B8-SET-105, B8-SET-121, B8-SET-300). */
export const B8VolumeSchema = z.int().min(0).max(B8_MAX_VOLUME);

/** A volume from 1 to 10 that cannot be silent (B8-SET-224, B8-SET-225, B8-SET-303). */
export const B8AudibleVolumeSchema = z.int().min(1).max(B8_MAX_VOLUME);

/**
 * An integer from `min` to `max` in steps of `step` counted from `min` (for example 100 to 250 in
 * steps of 5).
 *
 * @param min - Lowest value.
 * @param max - Highest value.
 * @param step - Distance between neighbouring values.
 * @returns A schema that rejects every other number.
 */
export function steppedInt(min: number, max: number, step: number): z.ZodInt {
  return z
    .int()
    .min(min)
    .max(max)
    .refine((value) => (value - min) % step === 0, {
      message: `Expected a value from ${String(min)} to ${String(max)} in steps of ${String(step)}`,
    });
}

/**
 * A number from `min` to `max` in steps of `step` counted from `min`, for decimal steps (for
 * example 25.0 to 45.0 in steps of 0.1).
 *
 * @param min - Lowest value.
 * @param max - Highest value.
 * @param step - Distance between neighbouring values.
 * @returns A schema that rejects every other number.
 */
export function steppedNumber(min: number, max: number, step: number): z.ZodNumber {
  return z
    .number()
    .min(min)
    .max(max)
    .refine(
      (value) => {
        const steps = (value - min) / step;
        return Math.abs(steps - Math.round(steps)) < STEP_TOLERANCE;
      },
      {
        message: `Expected a value from ${String(min)} to ${String(max)} in steps of ${String(step)}`,
      },
    );
}

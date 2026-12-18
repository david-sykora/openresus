import { z } from "zod";

/**
 * Value lists and shared value schemas of the MonitorD3 setup profile (03-power-and-setup,
 * "Setup profile", and the configuration tables of 04 to 09 and 12). Choices are closed unions: a
 * value outside its list is rejected.
 */

/** Selectable shock energies in joules (D3 MD-10): 1 to 10, then 15 to 360. */
export const D3_ENERGIES_J = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 100, 150, 170, 200, 300, 360,
] as const;

/** The energies an adult default can take (D3-SET-450, D3-SET-401). */
export const D3_ADULT_DEFAULT_ENERGIES_J = [100, 150, 170, 200, 300, 360] as const;

/** The energies a paediatric default can take (D3-SET-451, D3-SET-404). */
export const D3_PED_DEFAULT_ENERGIES_J = [10, 15, 20, 30, 50, 70, 100] as const;

/** The energies of the paediatric category: the energy list up to 100 J (D3-SET-405, D3-SET-406). */
export const D3_PED_ENERGIES_J = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 100] as const;

/** Lowest pacing rate of MonitorD3 in pulses per minute (D3 MD-14). */
export const MONITOR_D3_MIN_PACING_RATE_PPM = 30;

/** Highest pacing rate of MonitorD3 in pulses per minute (D3 MD-14). */
export const MONITOR_D3_MAX_PACING_RATE_PPM = 210;

/** Highest pacing current of MonitorD3 in milliamperes (D3 MD-14). */
export const MONITOR_D3_MAX_PACING_CURRENT_MA = 200;

/** Languages of the device screen: the locales that have a catalogue (D3-SET-010). */
export const D3_LANGUAGES = ["en", "cs", "uk"] as const;

/** Longest profile name in characters (D3-SET-012). */
export const D3_MAX_PROFILE_NAME_CHARS = 20;

/** The leads of the ECG rows (D3-SET-101, D3-SET-102). */
export const D3_ECG_LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V"] as const;

/** The leads a three-lead cable can show as ECG1 (D3-SET-101). */
export const D3_THREE_LEAD_LEADS = ["I", "II", "III"] as const;

/** The gains of an ECG row (D3-SET-103, OQ-2153). */
export const D3_ECG_GAINS = ["x0.25", "x0.5", "x1", "x2", "x4", "auto"] as const;

/** Sweep speeds of the ECG rows in mm per second (D3-SET-104). */
export const D3_ECG_SWEEPS_MM_PER_S = [6.25, 12.5, 25, 50] as const;

/** Sweep speeds of the SpO2 pleth in mm per second (D3-SET-130). */
export const D3_SPO2_SWEEPS_MM_PER_S = [12.5, 25] as const;

/** NIBP measurement intervals in minutes (D3-SET-140); the status reports the same list. */
export const D3_NIBP_INTERVALS_MIN = [
  1, 2, 2.5, 3, 5, 10, 15, 20, 30, 60, 90, 120, 180, 240, 480,
] as const;

/** Sweep speeds of the CO2 waveform in mm per second (D3-SET-151). */
export const D3_CO2_SWEEPS_MM_PER_S = [6.25, 12.5, 25] as const;

/** Upper ends of the CO2 scale in mmHg (D3-SET-152). */
export const D3_CO2_SCALES_MMHG = [15, 20, 25, 40, 50, 60, 80] as const;

/** Upper ends of the CO2 scale in kPa (D3-SET-153). */
export const D3_CO2_SCALES_KPA = [2, 2.5, 3.5, 5, 7, 8, 10] as const;

/** Apnea times of CO2 in seconds (D3-SET-154). */
export const D3_APNEA_TIMES_S = [10, 15, 20, 25, 30, 35, 40] as const;

/** Lengths of the alarm pause in minutes (D3-SET-211); `permanent` is the other choice. */
export const D3_ALARM_PAUSE_TIMES_MIN = [1, 2, 3, 5, 10, 15] as const;

/** Times after which a charge is removed again, in seconds (D3-SET-452, D3-SET-407). */
export const D3_AUTO_DISARM_TIMES_S = [30, 60, 90, 120] as const;

/** Lengths of the CPR time and the voice prompt interval in seconds (D3-SET-408, D3-SET-412). */
export const D3_CPR_TIMES_S = [30, 60, 90, 120, 150, 180] as const;

/** Steps of the pacing output in milliamperes (D3-SET-502). */
export const D3_PACER_OUTPUT_STEPS_MA = [1, 2, 5] as const;

/** Pulse widths of the pacer in milliseconds (D3-SET-504). */
export const D3_PACER_PULSE_WIDTHS_MS = [20, 40] as const;

/** The four digits of the manual therapy password, kept as text so that leading zeros survive. */
const PASSWORD_PATTERN = /^[0-9]{4}$/u;

/** Lowest battery charge in percent (%). */
const MIN_CHARGE_PERCENT = 0;

/** Highest battery charge in percent (%). */
const MAX_CHARGE_PERCENT = 100;

/** Highest volume of a tone (D3-SET-107, D3-SET-213, D3-SET-300). */
export const D3_MAX_VOLUME = 10;

/** A level of a tone or a prompt: `high`, `med` or `low` (D3-SET-131, D3-SET-454, D3-SET-411). */
export const D3LevelSchema = z.enum(["high", "med", "low"]);

/** The three priorities of an alarm (D3-SET-215, D3-SET-218, D3-SET-219). */
export const D3PrioritySchema = z.enum(["high", "medium", "low"]);

/** A volume from 0 (silent) to 10 (D3-SET-107, D3-SET-300). */
export const D3VolumeSchema = z.int().min(0).max(D3_MAX_VOLUME);

/** A volume from 1 to 10 that cannot be silent (D3-SET-213). */
export const D3AudibleVolumeSchema = z.int().min(1).max(D3_MAX_VOLUME);

/** The four-digit password of the manual therapy access (D3-SET-031, D3-SET-008). */
export const D3PasswordSchema = z.string().regex(PASSWORD_PATTERN);

/** One of the numeric NIBP intervals of D3-SET-140, in minutes. */
export const D3NibpIntervalMinSchema = z.literal(D3_NIBP_INTERVALS_MIN);

/** The CPR times of D3-SET-408 in seconds. */
export const D3CprTimeSchema = z.literal(D3_CPR_TIMES_S);

/** The CPR times or `off` (D3-SET-412, D3-SET-413). */
export const D3OptionalCprTimeSchema = z.union([z.literal("off"), D3CprTimeSchema]);

/**
 * An integer from `min` to `max` in steps of `step` counted from `min` (for example 100 to 200 in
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

/** What the battery slot holds at switch-on: a charge in percent or nothing (D3-SET-040). */
export const D3BatterySettingSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("charged"),
    /** Charge in percent (%), 0 to 100. */
    chargePercent: z.number().min(MIN_CHARGE_PERCENT).max(MAX_CHARGE_PERCENT),
  }),
  z.strictObject({ kind: z.literal("absent") }),
]);

import { z } from "zod";

/**
 * Value lists and shared value schemas of the MonitorC3 setup profile (03-power-and-setup,
 * "Setup profile"). Choices are closed unions: a value outside its list is rejected.
 */

/** Selectable shock energies in joules for adult therapy electrodes: 2, 3, 4, 5, 10, then 15 to 200 in steps of 5 (C3-SET-080). */
export const C3_ENERGIES_J = [
  2, 3, 4, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110,
  115, 120, 125, 130, 135, 140, 145, 150, 155, 160, 165, 170, 175, 180, 185, 190, 195, 200,
] as const;

/** Languages of the device screen: the locales that have a catalogue (C3-SET-010). */
export const C3_LANGUAGES = ["en", "cs", "uk"] as const;

/** Curve speeds of the ECG and the pleth in mm per second (C3-SET-040, C3-SET-055). */
export const C3_CURVE_SPEEDS_MM_PER_S = [12.5, 25, 50] as const;

/** Fixed amplifications of the ECG curve (C3-SET-041); `auto` is the other choice. */
export const C3_ECG_AMPLIFICATIONS = [0.25, 0.5, 1, 2] as const;

/** Speeds of the CO2 curve in mm per second (C3-SET-065). */
export const C3_CO2_SPEEDS_MM_PER_S = [3.13, 6.25, 12.5, 25] as const;

/** Upper ends of the CO2 scale in mmHg (C3-SET-066). */
export const C3_CO2_SCALES_MAX_MMHG = [60, 80, 100] as const;

/** Averaging times of the pulse oximetry (C3-SET-060). */
export const C3_OXIMETRY_AVERAGINGS = ["2-4s", "4-6s", "8s", "10s", "12s", "14s", "16s"] as const;

/** Numbers of compressions of the preShock CPR; `none` is the other choice (C3-SET-086). */
export const C3_PRESHOCK_CPR_COMPRESSIONS = [8, 10, 15, 20] as const;

/** NIBP measurement intervals in minutes (C3-SET-070); the status reports the same list. */
export const C3_NIBP_INTERVALS_MIN = [1, 2, 3, 5, 10, 15, 30, 60] as const;

// Four decimal digits, kept as text so that leading zeros survive.
const ACCESS_CODE_PATTERN = /^[0-9]{4}$/u;

/** Lowest volume of a tone or of the spoken prompts (C3-SET-046, C3-SET-107). */
export const C3_MIN_VOLUME = 3;

/** Highest volume of a tone or of the spoken prompts (C3-SET-046, C3-SET-107). */
export const C3_MAX_VOLUME = 10;

/** Lowest battery charge in percent (%). */
const MIN_CHARGE_PERCENT = 0;

/** Highest battery charge in percent (%). */
const MAX_CHARGE_PERCENT = 100;

/** A shock energy in joules from the energy list. */
export const C3EnergySchema = z.literal(C3_ENERGIES_J);

/** The four-digit access code of the manual mode (kept as text). */
export const C3AccessCodeSchema = z.string().regex(ACCESS_CODE_PATTERN);

/** A tone volume, 3 to 10. */
export const C3VolumeSchema = z.int().min(C3_MIN_VOLUME).max(C3_MAX_VOLUME);

/** A tone or voice volume that can also be switched `off`. */
export const C3OptionalVolumeSchema = z.union([z.literal("off"), C3VolumeSchema]);

/** The steps of the QRS/pulse tone softkey a mission can start with (C3-SET-159; the steps of C3-ECG-024). */
export const C3QrsToneStepSchema = z.enum(["off", "4", "6", "8", "10"]);

/** The tone variants of the QRS and pulse tone (C3-SET-047, C3-SET-057). */
export const C3ToneVariantSchema = z.enum(["tone1", "tone2", "tone3", "tone4"]);

/** The modes of the CPR metronome that can start by themselves (C3-SET-110, C3-SET-113). */
export const C3MetronomeAutostartSchema = z.enum([
  "off",
  "adult30to2",
  "adultContinuous",
  "child30to2",
  "child15to2",
  "childContinuous",
]);

/**
 * An integer from `min` to `max` in steps of `step` counted from `min` (for example 80 to 120 in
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

/** What a battery slot holds at switch-on: a charge in percent or nothing (C3-SET-140). */
export const C3BatterySettingSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("charged"),
    /** Charge in percent (%), 0 to 100. */
    chargePercent: z.number().min(MIN_CHARGE_PERCENT).max(MAX_CHARGE_PERCENT),
  }),
  z.strictObject({ kind: z.literal("absent") }),
]);

/** Most destinations a profile holds (C3-SET-156, OQ-859). */
export const C3_MAX_DESTINATION_COUNT = 50;

/** Longest destination name in characters (C3-SET-157, OQ-859): the length of a MonitorL15 site name. */
export const C3_MAX_DESTINATION_NAME_CHARS = 14;

/** The recipient types of the phone book (C3-SET-157): they differ only in the type text of the dialog (OQ-858). */
export const C3_DESTINATION_KINDS = ["fax", "server", "serverAuto", "email"] as const;

/** A destination name: 1 to 14 characters. */
export const C3DestinationNameSchema = z.string().min(1).max(C3_MAX_DESTINATION_NAME_CHARS);

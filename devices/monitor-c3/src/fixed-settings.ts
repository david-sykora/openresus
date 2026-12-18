/**
 * The settings of the device configuration that are not profile fields, and what the simulator does
 * with each one instead (03-power-and-setup, "Device settings that are not profile fields",
 * C3-SET-006): a constant, the wall clock of the host, or nothing at all.
 */

/**
 * The setting has no effect and no control: `notSimulated` (not simulated) or `replacedByProfile`
 * (the configuration functions are replaced by the instructor-side profile, C3-SET-014,
 * C3-PWR-093).
 */
export interface InertSetting {
  readonly kind: "notSimulated" | "replacedByProfile";
  readonly id: string;
}

/**
 * The setting is replaced by the local date and time of the host, which the device reads from the
 * injected wall clock (C3-SET-012, C3-PWR-072); nothing on the device sets them.
 */
export interface WallClockSetting {
  readonly kind: "wallClock";
  readonly id: string;
}

/** The setting is a constant of the device: the value of the factory settings or of the fixed view. */
export interface ConstantSetting {
  readonly kind: "constant";
  readonly id: string;
  /** What the constant is, in words. */
  readonly meaning: string;
}

/** What the simulator does with a setting that is not a profile field. */
export type FixedSetting = InertSetting | WallClockSetting | ConstantSetting;

/**
 * The rows of the table, in the order of the specification. No device code reads this list: it is an
 * executable copy of the table of 03-power-and-setup, which the retention tests compare with the
 * specification row by row (C3-SET-006), so a change of the table cannot go unnoticed.
 */
export const FIXED_SETTINGS: readonly FixedSetting[] = [
  { kind: "wallClock", id: "C3-SET-012" },
  { kind: "replacedByProfile", id: "C3-SET-014" },
  { kind: "notSimulated", id: "C3-SET-020" },
  { kind: "notSimulated", id: "C3-SET-021" },
  { kind: "notSimulated", id: "C3-SET-022" },
  { kind: "constant", id: "C3-SET-030", meaning: "four curve lines (the factory View 1)" },
  { kind: "constant", id: "C3-SET-031", meaning: "the curves II/DE, III, Pleth and CO2 of View 1" },
  {
    kind: "constant",
    id: "C3-SET-032",
    meaning: "the parameters HR, SpO2, PR, CO2 and NIBP of View 1",
  },
  { kind: "constant", id: "C3-SET-033", meaning: "the parameter mode Horizontal" },
  { kind: "constant", id: "C3-SET-034", meaning: "View 1; the Views softkey shows the notice" },
  {
    kind: "constant",
    id: "C3-SET-049",
    meaning: "monitoring filter 25 Hz low pass, 0.5 Hz high pass",
  },
  {
    kind: "constant",
    id: "C3-SET-050",
    meaning: "12-lead ECG preview 6.25 mm/s and diagnostic low pass 150 Hz, Filter to 40 Hz",
  },
  { kind: "constant", id: "C3-SET-058", meaning: "respiration rate priority CO2" },
  { kind: "constant", id: "C3-SET-094", meaning: "biphasic impulse 6/4 ms" },
  {
    kind: "constant",
    id: "C3-SET-095",
    meaning: "the Connect softkey is shown in AED and manual mode",
  },
  { kind: "constant", id: "C3-SET-115", meaning: "pacer start values DEMAND, 0 mA, 70/min" },
  { kind: "constant", id: "C3-SET-116", meaning: "pacer ranges: see PACER_RANGES" },
  { kind: "constant", id: "C3-SET-121", meaning: "the pacer authorisation is disabled" },
  { kind: "notSimulated", id: "C3-SET-143" },
];

/** The pacer start values, which `Off` resets to: DEMAND, 0 mA, 70/min (C3-SET-115). */
export const PACER_START_VALUES = {
  mode: "demand",
  currentMa: 0,
  rateBpm: 70,
} as const;

/** The ranges of the pacer (C3-SET-116). */
export const PACER_RANGES = {
  /** Frequency in FIX and DEMAND: 30 to 150 /min in steps of 5. */
  frequency: { minPerMin: 30, maxPerMin: 150, stepPerMin: 5 },
  /** Frequency in OVERDRIVE: 30 to 300 /min in steps of 1. */
  overdriveFrequency: { minPerMin: 30, maxPerMin: 300, stepPerMin: 1 },
  /** Intensity: 0 to 150 mA. */
  intensity: { minMa: 0, maxMa: 150 },
} as const;

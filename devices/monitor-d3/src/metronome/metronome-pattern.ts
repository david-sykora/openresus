import type { PatientCategory } from "../machine/trainee-settings.js";

/** The beats follow each other every 60/110 s, 545 ms (D3-CPR-003, MD-22). */
export const BEAT_INTERVAL_MS = 545;

/** A value of `cpr.modeAdu` and `cpr.modePed` (D3-SET-458, D3-SET-459). */
export type CprModeSetting = "30:2" | "15:2" | "compressionOnly";

/** The ratio of a cycle with ventilations. */
export type CprRatio = "30:2" | "15:2";

/**
 * After the last beat of a cycle the next beat sounds this much later (D3-CPR-004): 8.6 s with
 * `30:2` (OQ-2303); with `15:2` one beat interval plus a ventilation phase of 4 s, so that the
 * pause of two breaths does not take half of the cycle (OQ-2306).
 */
export const VENTILATION_PAUSE_MS: Readonly<Record<CprRatio, number>> = {
  "30:2": 8600,
  "15:2": 4545,
};

/** Compressions and ventilations: `compressions` beats, then a ventilation pause, repeated. */
export interface RatioPattern {
  readonly kind: "ratio";
  readonly ratio: CprRatio;
  /** The beats of one cycle: 30 or 15. */
  readonly compressions: number;
}

/** Compressions only: beats every 545 ms without pauses (D3-CPR-006). */
export interface ContinuousPattern {
  readonly kind: "continuous";
}

/** The pattern of a metronome. */
export type MetronomePattern = RatioPattern | ContinuousPattern;

/** The patient size the pattern is for, as the protocol names it (D3-CPR-008). */
export type MetronomePatientSize = "adult" | "child";

/**
 * The pattern of a setup value (D3-CPR-002, D3-CPR-004, D3-CPR-006).
 *
 * @param mode - `cpr.modeAdu` or `cpr.modePed`.
 * @returns The pattern.
 */
export function patternOf(mode: CprModeSetting): MetronomePattern {
  switch (mode) {
    case "30:2":
      return { kind: "ratio", ratio: "30:2", compressions: 30 };
    case "15:2":
      return { kind: "ratio", ratio: "15:2", compressions: 15 };
    case "compressionOnly":
      return { kind: "continuous" };
  }
}

/**
 * The patient size the pattern is for (D3-CPR-008): `adult` for `Adu`, `child` for `Ped`.
 *
 * @param category - The patient category at the start.
 * @returns The size.
 */
export function patientSizeOf(category: PatientCategory): MetronomePatientSize {
  return category === "adult" ? "adult" : "child";
}

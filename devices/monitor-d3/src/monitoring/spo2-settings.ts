import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";

/** The sweep speeds of the pleth row in mm/s (D3-SPO-010). */
export type PlethSweep = MonitorD3SetupProfile["spo2"]["sweepMmPerS"];

/** `Sensitivity` (D3-SPO-021): the averaging time of the values. */
export type Sensitivity = MonitorD3SetupProfile["spo2"]["sensitivity"];

/** The pleth sweep speeds in the order of the list (D3-SPO-010). */
export const PLETH_SWEEPS: readonly PlethSweep[] = [12.5, 25];

/** The sensitivities in the order of the list (D3-SPO-021). */
export const SENSITIVITIES: readonly Sensitivity[] = ["high", "med", "low"];

/**
 * Everything the trainee changes in `SpO2 Setup` (D3-PWR-091): it lives in the trainee settings and
 * starts from the profile at every switch-on (D3-SET-130 to D3-SET-132).
 */
export interface Spo2Settings {
  /** `Sweep` of the pleth row (D3-SET-130). */
  readonly sweepMmPerS: PlethSweep;
  /** `Sensitivity` (D3-SET-131). */
  readonly sensitivity: Sensitivity;
  /** `NIBP Simul` (D3-SET-132): the alarm system reads it. */
  readonly nibpSimul: boolean;
}

/**
 * The SpO2 settings at a switch-on (D3-SET-130 to D3-SET-132).
 *
 * @param profile - The setup profile in force.
 * @returns The settings.
 */
export function initialSpo2Settings(profile: MonitorD3SetupProfile): Spo2Settings {
  const { spo2 } = profile;
  return {
    sweepMmPerS: spo2.sweepMmPerS,
    sensitivity: spo2.sensitivity,
    nibpSimul: spo2.nibpSimul,
  };
}

/** The averaging time of each sensitivity in seconds (D3-SPO-003): `High` 7 s, `Med` 9 s, `Low` 11 s. */
const AVERAGING_S: Readonly<Record<Sensitivity, number>> = { high: 7, med: 9, low: 11 };

/**
 * The averaging time of a sensitivity (D3-SPO-003).
 *
 * @param sensitivity - `Sensitivity` in force.
 * @returns The time in milliseconds.
 */
export function averagingMsOf(sensitivity: Sensitivity): number {
  return entryOf(AVERAGING_S, sensitivity) * 1000;
}

import type { Rng } from "@openresus/kernel";

import { createBandNoise } from "./band-noise.js";
import { vectorFromAngles } from "./heart-vector.js";

import type { DipoleSignal } from "./dipole-signal.js";

/** Standard deviation of the slow baseline wander in millivolts (peak to peak about 0.03 mV). */
export const BASELINE_WANDER_SIGMA_MV = 0.008;

/** Frequency band of the baseline wander in hertz (breathing and slow electrode drift). */
const WANDER_BAND_HZ = { lowHz: 0.05, highHz: 0.4 } as const;

/** Number of sinusoids of the wander. */
const WANDER_COMPONENTS = 6;

/** Direction of the wander (the heart moves with breathing along the long axis of the body), a vector of length 1. */
const WANDER_VECTOR = vectorFromAngles(1, 75, 45);

/**
 * Largest peak-to-peak amplitude of the baseline wander in lead II-like
 * directions, in millivolts: twice the bound of the noise.
 */
export const MAX_WANDER_PEAK_TO_PEAK_MV =
  2 * BASELINE_WANDER_SIGMA_MV * Math.sqrt(2 * WANDER_COMPONENTS);

/**
 * Creates the slow baseline wander that every ECG has, including the flat
 * line of asystole.
 *
 * @param rng - Source of the noise; it is consumed.
 * @param sigmaMv - Standard deviation along the dipole in millivolts.
 * @returns A dipole signal.
 */
export function createBaselineWander(rng: Rng, sigmaMv: number): DipoleSignal {
  const noise = createBandNoise(rng, { ...WANDER_BAND_HZ, components: WANDER_COMPONENTS });
  return {
    vector: WANDER_VECTOR,
    valueAt(timeMs: number): number {
      return sigmaMv * noise.valueAt(timeMs);
    },
  };
}

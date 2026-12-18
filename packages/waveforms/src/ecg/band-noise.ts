import type { Rng } from "@openresus/kernel";

/** Milliseconds in a second. */
const MS_PER_SECOND = 1000;

/** One sinusoid of a noise generator. */
interface NoiseComponent {
  /** Angular frequency in radians per second. */
  readonly omega: number;
  /** Phase in radians. */
  readonly phase: number;
}

/** Settings of {@link createBandNoise}. */
export interface BandNoiseOptions {
  /** Lowest frequency in hertz. */
  readonly lowHz: number;
  /** Highest frequency in hertz, not below `lowHz`. */
  readonly highHz: number;
  /** Number of sinusoids (at least 1); more give a more noise-like signal. */
  readonly components: number;
}

/**
 * Seeded, band-limited noise as a function of session time: a sum of
 * sinusoids with random frequencies in a band and random phases. Because it
 * is a closed-form function of time, any window can be asked in any order
 * with the same values.
 */
export interface BandNoise {
  /**
   * Value of the noise.
   *
   * @param timeMs - Session time in milliseconds.
   * @returns A value with zero mean and standard deviation 1, never beyond
   *   {@link BandNoise.maxAbs}.
   */
  valueAt(timeMs: number): number;
  /** Bound of the absolute value (all sinusoids in phase). */
  readonly maxAbs: number;
}

/**
 * Creates a band-limited noise generator.
 *
 * @param rng - Source of the frequencies and phases; it is consumed.
 * @param options - Band and number of sinusoids.
 * @returns The noise.
 */
export function createBandNoise(rng: Rng, options: BandNoiseOptions): BandNoise {
  const parts: readonly NoiseComponent[] = Array.from({ length: options.components }, () => ({
    omega: 2 * Math.PI * rng.float(options.lowHz, options.highHz),
    phase: rng.float(0, 2 * Math.PI),
  }));
  const amplitude = Math.sqrt(2 / options.components);
  return {
    maxAbs: amplitude * options.components,
    valueAt(timeMs: number): number {
      const seconds = timeMs / MS_PER_SECOND;
      let sum = 0;
      for (const part of parts) {
        sum += Math.sin(part.omega * seconds + part.phase);
      }
      return amplitude * sum;
    },
  };
}

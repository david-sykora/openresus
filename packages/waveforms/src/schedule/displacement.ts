import { createSeededRng } from "@openresus/kernel";
import type { Rng } from "@openresus/kernel";

import { MIN_BEAT_INTERVAL_MS } from "./beat-event.js";

/** Shortest period of the respiratory modulation of a sinus rate, in milliseconds (20 breaths per minute). */
export const RESPIRATORY_PERIOD_MIN_MS = 3000;

/** Longest period of the respiratory modulation of a sinus rate, in milliseconds (12 breaths per minute). */
export const RESPIRATORY_PERIOD_MAX_MS = 5000;

/** Beat-to-beat noise is cut off at this many standard deviations. */
const NOISE_CLIP_SIGMAS = 3;
const TWO_PI = 2 * Math.PI;
const SQRT_TWO = Math.SQRT2;

/**
 * Extra distance kept between two beats on top of the refractory minimum, so
 * that rounding times to whole milliseconds can never close the gap.
 */
const ROUNDING_MARGIN_MS = 1;

/** How the beats of one rhythm are moved off a regular grid. */
export interface DisplacementOptions {
  /** Seed of the rhythm. */
  readonly seed: number;
  /** Distance of the regular grid in milliseconds. */
  readonly periodMs: number;
  /** Relative standard deviation of the beat interval caused by beat-to-beat noise. */
  readonly noiseVariability: number;
  /** Relative standard deviation of the beat interval caused by respiration. */
  readonly respiratoryVariability: number;
}

/**
 * Moves the beat with a given index off its place on the regular grid. The
 * movement is a pure function of seed and index.
 */
export interface Displacement {
  /** Largest absolute movement in milliseconds. */
  readonly limitMs: number;
  /**
   * Movement of the beat with the given index in milliseconds; 0 for index 0,
   * so a rhythm starts exactly on the grid.
   *
   * @param index - Beat index, a non-negative integer.
   */
  shiftMs(index: number): number;
}

function standardNormal(rng: Rng): number {
  // Box-Muller; `1 - next()` lies in (0, 1], so the logarithm is finite.
  const radius = Math.sqrt(-2 * Math.log(1 - rng.next()));
  const angle = TWO_PI * rng.next();
  const value = radius * Math.cos(angle);
  return Math.max(-NOISE_CLIP_SIGMAS, Math.min(NOISE_CLIP_SIGMAS, value));
}

/**
 * Largest movement of a beat that keeps neighbouring beats of a grid with the
 * given period at least the refractory minimum apart.
 *
 * @param periodMs - Distance of the grid in milliseconds.
 */
export function displacementLimitMs(periodMs: number): number {
  return Math.max(0, (periodMs - MIN_BEAT_INTERVAL_MS - ROUNDING_MARGIN_MS) / 2);
}

/**
 * Creates the displacement of a regular beat grid. Beat-to-beat noise is a
 * seeded normal variate per beat index (an interval is the difference of two
 * movements, so the interval has `noiseVariability` times the period as its
 * standard deviation). Respiration moves the beats along a sine whose period
 * (3 to 5 s) and phase come from the seed; its amplitude makes the interval
 * modulation have `respiratoryVariability` times the period as its standard
 * deviation (small-movement approximation).
 *
 * @param options - Seed, grid and variability of the rhythm.
 * @returns The displacement.
 */
export function createDisplacement(options: DisplacementOptions): Displacement {
  const { seed, periodMs, noiseVariability, respiratoryVariability } = options;
  const base = createSeededRng(seed);
  const respiration = base.fork("respiration");
  const respiratoryPeriodMs = respiration.float(
    RESPIRATORY_PERIOD_MIN_MS,
    RESPIRATORY_PERIOD_MAX_MS,
  );
  const phase = respiration.float(0, TWO_PI);
  const noiseSigmaMs = (periodMs * noiseVariability) / SQRT_TWO;
  const respiratoryAmplitudeMs = (SQRT_TWO * respiratoryVariability * respiratoryPeriodMs) / TWO_PI;
  const hasVariability = noiseVariability > 0 || respiratoryVariability > 0;
  const limitMs = hasVariability ? displacementLimitMs(periodMs) : 0;

  const shiftMs = (index: number): number => {
    if (index === 0) {
      return 0;
    }
    const noiseMs =
      noiseSigmaMs === 0 ? 0 : noiseSigmaMs * standardNormal(base.fork(`jitter:${String(index)}`));
    const angle = (TWO_PI * index * periodMs) / respiratoryPeriodMs + phase;
    const respiratoryMs = respiratoryAmplitudeMs * (Math.sin(angle) - Math.sin(phase));
    return Math.max(-limitMs, Math.min(limitMs, noiseMs + respiratoryMs));
  };
  return { limitMs, shiftMs };
}

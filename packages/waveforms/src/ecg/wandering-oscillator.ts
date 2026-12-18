import type { Rng } from "@openresus/kernel";

/** A range of frequencies in hertz. */
export interface FrequencyRange {
  readonly lowHz: number;
  readonly highHz: number;
}

/** A slow sinusoidal movement used to modulate frequency or amplitude. */
export interface SlowMovement {
  /** Angular frequency in radians per second. */
  readonly omega: number;
  /** Phase in radians. */
  readonly phase: number;
}

/** Number of slow movements that make up the random walk of one frequency. */
const WALK_STEPS = 8;

/** Range of the rates of the slow movements of a frequency walk in hertz. */
const WALK_RATE_HZ: FrequencyRange = { lowHz: 0.08, highHz: 2.5 };

/**
 * Draws a slow movement.
 *
 * @param rng - Source of the values; it is consumed.
 * @param range - Range of the rate of the movement in hertz.
 * @returns The movement.
 */
export function slowMovement(rng: Rng, range: FrequencyRange): SlowMovement {
  return {
    omega: 2 * Math.PI * rng.float(range.lowHz, range.highHz),
    phase: rng.float(0, 2 * Math.PI),
  };
}

/** A slow movement together with how far it swings the frequency in hertz. */
interface SwingingMovement extends SlowMovement {
  readonly swing: number;
}

/** An oscillator whose momentary frequency wanders around a centre; the phase is a closed form of time. */
export interface WanderingOscillator {
  readonly centreHz: number;
  readonly phase: number;
  readonly walk: readonly SwingingMovement[];
}

/** Settings of {@link createWanderingOscillator}. */
export interface WanderingOscillatorOptions {
  /** Centre frequency in hertz. */
  readonly centreHz: number;
  /** Largest deviation of the momentary frequency from the centre in hertz. */
  readonly reachHz: number;
  /** Range of the rates of the slow movements in hertz (faster or slower walks); a default when absent. */
  readonly walkRateHz?: FrequencyRange;
}

/**
 * Creates an oscillator whose frequency wanders like a random walk: a sum of
 * slow seeded movements, the slower ones swinging further (a brown-like
 * spectrum), scaled so the frequency never deviates by more than `reachHz`.
 *
 * @param rng - Source of the movements and the start phase; it is consumed.
 * @param options - Centre frequency and reach.
 * @returns The oscillator.
 */
export function createWanderingOscillator(
  rng: Rng,
  options: WanderingOscillatorOptions,
): WanderingOscillator {
  const movements = Array.from({ length: WALK_STEPS }, () =>
    slowMovement(rng, options.walkRateHz ?? WALK_RATE_HZ),
  );
  const total = movements.reduce((sum, move) => sum + 1 / Math.sqrt(move.omega), 0);
  return {
    centreHz: options.centreHz,
    phase: rng.float(0, 2 * Math.PI),
    walk: movements.map((move) => ({
      ...move,
      swing: options.reachHz / Math.sqrt(move.omega) / total,
    })),
  };
}

/**
 * Phase of an oscillator: the integral of its wandering frequency.
 *
 * @param oscillator - The oscillator.
 * @param seconds - Session time in seconds.
 * @returns The phase in radians.
 */
export function oscillatorPhaseAt(oscillator: WanderingOscillator, seconds: number): number {
  let cycles = oscillator.centreHz * seconds;
  for (const move of oscillator.walk) {
    // The frequency is centre + swing * sin(omega t + phase); its integral gives the cosine.
    cycles -= (move.swing / move.omega) * Math.cos(move.omega * seconds + move.phase);
  }
  return 2 * Math.PI * cycles + oscillator.phase;
}

import { createSeededRng } from "@openresus/kernel";
import type { Rng } from "@openresus/kernel";

/** Milliseconds in a minute. */
const MS_PER_MINUTE = 60_000;

/**
 * Largest displacement of a breath from the grid of the respiratory rate as a
 * share of the breath interval. Below 0.5 / 2, so two breaths are never closer
 * than 0.8 of the interval and never swap places.
 */
export const BREATH_JITTER_SHARE = 0.1;

/** One breath cycle: from the onset of its exhalation to the onset of the next. */
export interface BreathCycle {
  /** Session time of the onset of the exhalation in milliseconds. */
  readonly startMs: number;
  /** Session time of the onset of the next breath in milliseconds. */
  readonly endMs: number;
}

/** The breaths of one patient as a pure function of session time. */
export interface BreathSchedule {
  /**
   * The breath cycle that a time lies in.
   *
   * @param timeMs - Session time in milliseconds.
   * @returns The cycle, or `undefined` before the first breath.
   */
  cycleAt(timeMs: number): BreathCycle | undefined;
}

/** Settings of {@link createBreathSchedule}. */
export interface BreathScheduleOptions {
  /** Seed of the displacements. */
  readonly seed: number;
  /** Session time of the first breath in milliseconds. */
  readonly startedAtMs: number;
  /** Respiratory rate in breaths per minute (above 0). */
  readonly rr: number;
}

function onsetOf(rng: Rng, options: BreathScheduleOptions, index: number): number {
  const intervalMs = MS_PER_MINUTE / options.rr;
  const displacementMs =
    index === 0
      ? 0
      : BREATH_JITTER_SHARE * intervalMs * rng.fork(`breath:${String(index)}`).float(-1, 1);
  return options.startedAtMs + index * intervalMs + displacementMs;
}

/**
 * Creates the breath schedule: breath `n` starts at `startedAtMs + n * 60000 / rr`
 * moved by a seeded displacement of up to {@link BREATH_JITTER_SHARE} of the
 * interval (none for the first breath). The displacement of breath `n` comes
 * from the seed and `n` alone, so any window gives the same breaths.
 *
 * @param options - Seed, start and respiratory rate.
 * @returns The schedule.
 */
export function createBreathSchedule(options: BreathScheduleOptions): BreathSchedule {
  const rng = createSeededRng(options.seed).fork("capnogram");
  const intervalMs = MS_PER_MINUTE / options.rr;
  return {
    cycleAt(timeMs: number): BreathCycle | undefined {
      if (timeMs < options.startedAtMs) {
        return undefined;
      }
      const grid = Math.floor((timeMs - options.startedAtMs) / intervalMs);
      for (let index = grid + 1; index >= Math.max(0, grid - 1); index -= 1) {
        const startMs = onsetOf(rng, options, index);
        if (startMs <= timeMs) {
          return { startMs, endMs: onsetOf(rng, options, index + 1) };
        }
      }
      return undefined;
    },
  };
}

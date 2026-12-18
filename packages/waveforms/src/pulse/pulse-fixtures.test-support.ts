import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm, RhythmCategory } from "@openresus/protocol";

import {
  BEAT_FIXTURES,
  CONTINUOUS_FIXTURES,
  FIXTURE_SEED,
  rhythmOf,
} from "../schedule/fixtures.test-support.js";

import type { RhythmFixture } from "../schedule/fixtures.test-support.js";

/**
 * Test helpers of the pleth and capnogram tests (not exported from the package).
 */

/** Samples per second of the pleth channel. */
export const PULSE_RATE_HZ = 100;

/** The seed of the fixtures. */
export const SEED = FIXTURE_SEED;

function fixtureNamed(name: string): RhythmFixture {
  const found = [...BEAT_FIXTURES, ...CONTINUOUS_FIXTURES].find((fixture) => fixture.name === name);
  if (found === undefined) {
    throw new Error(`No fixture named ${name}`);
  }
  return found;
}

/**
 * A rhythm of a fixture with a category.
 *
 * @param name - Name of the fixture.
 * @param category - Whether the rhythm perfuses; the fixtures perfuse.
 * @param seed - Seed of the rhythm.
 * @param startedAtMs - Start of the rhythm.
 * @returns The rhythm.
 */
export function rhythmNamed(
  name: string,
  category: RhythmCategory = "perfusing",
  seed: number = SEED,
  startedAtMs = 0,
): PatientRhythm {
  return PatientRhythmSchema.parse({
    ...rhythmOf(fixtureNamed(name), seed, startedAtMs),
    category,
  });
}

/** Normal sinus rhythm at 80 per minute that perfuses. */
export function sinus(startedAtMs = 0, seed: number = SEED): PatientRhythm {
  return rhythmNamed("sinus", "perfusing", seed, startedAtMs);
}

/** Pulseless electrical activity: sinus complexes without output. */
export function pea(startedAtMs = 0): PatientRhythm {
  return rhythmNamed("sinus", "nonPerfusing", SEED, startedAtMs);
}

/** Ventricular fibrillation (no output). */
export function fibrillation(startedAtMs = 0): PatientRhythm {
  return rhythmNamed("vf", "nonPerfusing", SEED, startedAtMs);
}

/** Asystole (no output). */
export function asystole(startedAtMs = 0): PatientRhythm {
  return rhythmNamed("asystole", "nonPerfusing", SEED, startedAtMs);
}

/**
 * Largest absolute difference of two equally long sample lists.
 *
 * @param first - Samples.
 * @param second - Samples.
 * @returns The largest difference; infinite when the lengths differ.
 */
export function maxDifference(first: ArrayLike<number>, second: ArrayLike<number>): number {
  if (first.length !== second.length) {
    return Infinity;
  }
  const other = Array.from(second);
  return Array.from(first).reduce(
    (largest, value, index) => Math.max(largest, Math.abs(value - (other.at(index) ?? Infinity))),
    0,
  );
}

/**
 * Indices of the highest samples of the runs above a threshold, one per run.
 *
 * @param samples - The samples.
 * @param threshold - Height above which a run counts.
 * @returns The index of the highest sample of each run above the threshold.
 */
export function peaksAbove(samples: ArrayLike<number>, threshold: number): readonly number[] {
  const values = Array.from(samples);
  const peaks: number[] = [];
  let best = -1;
  for (const [index, value] of [...values, -Infinity].entries()) {
    if (value > threshold) {
      best = best < 0 || value > (values.at(best) ?? -Infinity) ? index : best;
    } else if (best >= 0) {
      peaks.push(best);
      best = -1;
    }
  }
  return peaks;
}

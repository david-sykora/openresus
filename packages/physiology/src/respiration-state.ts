import type { Rng } from "@openresus/kernel";
import type { Respiration } from "@openresus/protocol";

import { roundVital } from "./vital-values.js";

/** Largest seed (unsigned 32-bit integer). */
const MAX_SEED = 0xff_ff_ff_ff;

/**
 * The breath schedule of the patient as the model keeps it: what clients see
 * (`seed`, `startedAtMs`) plus the bookkeeping that tells when breathing starts
 * again.
 */
export interface RespirationState extends Respiration {
  /** Whether the patient breathes (the displayed respiratory rate is above 0). */
  readonly breathing: boolean;
  /** How many times breathing has started again after apnoea; 0 for the first breathing. */
  readonly restarts: number;
}

/**
 * Seed of a breath schedule: the `respiration` fork of the generator, forked
 * again by the number of the start (a fork does not advance its parent, so the
 * number keeps the seeds of different starts apart).
 *
 * @param rng - The patient's generator.
 * @param restarts - Number of the start; 0 for the first breathing.
 * @returns A seed, an unsigned 32-bit integer.
 */
export function respirationSeed(rng: Rng, restarts: number): number {
  return rng.fork("respiration").fork(String(restarts)).int(0, MAX_SEED);
}

/**
 * Tells whether a respiratory rate, as it is displayed (rounded to a whole
 * number of breaths per minute), is breathing.
 *
 * @param rr - Respiratory rate in breaths per minute.
 * @returns `true` when the rounded rate is above 0.
 */
export function isBreathing(rr: number): boolean {
  return roundVital("rr", rr) > 0;
}

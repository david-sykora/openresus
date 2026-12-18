import { createCompressionRng, compressionShape, compressionSize } from "../ecg/overlay-signals.js";

import type { CprOverlay } from "../ecg/ecg-overlays.js";

/** Milliseconds in a minute. */
const MS_PER_MINUTE = 60_000;

/** Number of steps in which the peak of the push is looked for. */
const PEAK_SEARCH_STEPS = 720;

/** Position in the compression cycle at which the push peaks, as a share of the cycle. */
const PUSH_PEAK_POSITION =
  Array.from({ length: PEAK_SEARCH_STEPS }, (_, step) => step).reduce(
    (best, step) =>
      compressionShape(step / PEAK_SEARCH_STEPS) > compressionShape(best / PEAK_SEARCH_STEPS)
        ? step
        : best,
    0,
  ) / PEAK_SEARCH_STEPS;

/** The highest value of the push lobe of the compression shape, which normalises it. */
const PUSH_PEAK = Math.max(
  ...Array.from({ length: PEAK_SEARCH_STEPS }, (_, step) =>
    compressionShape(step / PEAK_SEARCH_STEPS),
  ),
);

/** Compressions as pulses: the rate, the quality and the sizes of one patient. */
export interface CompressionTrain {
  /**
   * Strength of the compression pulse at a time.
   *
   * @param timeMs - Session time in milliseconds, already moved back by the delay of the channel.
   * @returns A value from 0 up to the size of the compression (about 1) times the quality: 0 between pushes.
   */
  readonly valueAt: (timeMs: number) => number;
  /**
   * Strength of the compression with a relaxation: the push rises to its
   * peak and then falls off exponentially instead of dropping to 0, so the
   * value never leaves a flat floor between compressions. The tail of one
   * compression carries on under the rise of the next (the higher counts).
   *
   * @param timeMs - Session time in milliseconds.
   * @param relaxMs - Time constant of the fall in milliseconds.
   * @returns A value from 0 up to the size of the compression times the quality.
   */
  readonly relaxedAt: (timeMs: number, relaxMs: number) => number;
}

/**
 * The positive lobe of one compression (the push of the ECG artefact) as a
 * unipolar pulse that peaks at 1.
 *
 * @param position - Position in the compression cycle, from 0 up to 1.
 * @returns A value from 0 to 1.
 */
export function compressionPush(position: number): number {
  return Math.max(0, compressionShape(position)) / PUSH_PEAK;
}

/**
 * Creates the compression pulses of a patient. Compression `n` starts at
 * `n * 60000 / rateCpm` from session time 0, like the artefact in the ECG, and
 * has the size the ECG gives it.
 *
 * @param seed - Seed of the current rhythm.
 * @param overlay - Rate and quality.
 * @returns The train.
 */
export function createCompressionTrain(seed: number, overlay: CprOverlay): CompressionTrain {
  const rng = createCompressionRng(seed);
  const periodMs = MS_PER_MINUTE / overlay.rateCpm;
  const strengthOf = (index: number): number => overlay.quality * compressionSize(rng, index);
  return {
    valueAt: (timeMs: number): number => {
      const cycles = timeMs / periodMs;
      const index = Math.floor(cycles);
      return strengthOf(index) * compressionPush(cycles - index);
    },
    relaxedAt: (timeMs: number, relaxMs: number): number => {
      const cycles = timeMs / periodMs;
      const index = Math.floor(cycles);
      const position = cycles - index;
      const own =
        position < PUSH_PEAK_POSITION
          ? compressionPush(position)
          : Math.exp(-((position - PUSH_PEAK_POSITION) * periodMs) / relaxMs);
      const carried = Math.exp(-((position + 1 - PUSH_PEAK_POSITION) * periodMs) / relaxMs);
      return Math.max(strengthOf(index) * own, strengthOf(index - 1) * carried);
    },
  };
}

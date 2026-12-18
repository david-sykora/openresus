import { LandingPicturesError } from "./landing-pictures-error.js";

/** The step of the sampling of the screen, in ms. */
export const SEARCH_STEP_MS = 25;

/**
 * The time after which the three periodic parts of the picture are in the same state again, in ms:
 * the flash of the numerics (500 ms drawn, 500 ms not drawn, D3-ALM-105) and the seconds of the top
 * row repeat every 1000 ms, the medium lamp (800 ms lit, 800 ms dark, D3-ALM-111) every 1600 ms, so
 * all three repeat every 8000 ms. The flash and the lamp start together in the frame the alarm
 * becomes active and drift apart from the second cycle on.
 */
export const COMMON_PERIOD_MS = 8_000;

/** The number of samples of one common period. */
export const SAMPLE_COUNT = COMMON_PERIOD_MS / SEARCH_STEP_MS;

/**
 * How far a picture must be from every edge, in ms: 120 ms and the
 * {@link SEARCH_STEP_MS} of the step that finds an edge.
 */
export const EDGE_MARGIN_MS = 120 + SEARCH_STEP_MS;

/** What the screen shows at one step: the three parts that have edges. */
export interface MomentSample {
  /** The SpO2 value is drawn (the drawn phase of the flash). */
  readonly drawn: boolean;
  /** The alarm lamp is lit. */
  readonly lit: boolean;
  /** The date and time of the top row; it changes at every whole second. */
  readonly second: string;
}

/** Whether two samples differ in a part that has an edge between them. */
function edgeBetween(before: MomentSample, after: MomentSample): boolean {
  return before.drawn !== after.drawn || before.lit !== after.lit || before.second !== after.second;
}

/**
 * The positions of the edges in a cycle of samples, as the index of the first sample after each edge.
 * The sample after the last one is the first (the cycle is one common period).
 */
function edgeIndices(samples: readonly MomentSample[]): readonly number[] {
  const edges: number[] = [];
  samples.forEach((sample, index) => {
    const before = samples.at(index - 1);
    if (before !== undefined && edgeBetween(before, sample)) {
      edges.push(index);
    }
  });
  return edges;
}

/** The distance of two positions of a cycle of `length` steps, in steps. */
function cycleDistance(a: number, b: number, length: number): number {
  const apart = Math.abs(a - b) % length;
  return Math.min(apart, length - apart);
}

/**
 * The step of the common period at which the picture is taken: the sample with the numeric drawn and
 * the lamp lit that is farthest from every edge of the flash, the lamp and the seconds, at least
 * {@link EDGE_MARGIN_MS} from each. The earliest of equally good samples wins.
 *
 * @param samples - One sample per {@link SEARCH_STEP_MS} over one {@link COMMON_PERIOD_MS}.
 * @returns The index of the sample.
 * @throws {LandingPicturesError} When no sample has the numeric drawn and the lamp lit at that distance.
 */
export function pictureStepOf(samples: readonly MomentSample[]): number {
  const edges = edgeIndices(samples);
  let best = -1;
  let bestDistance = -1;
  samples.forEach((sample, index) => {
    if (!sample.drawn || !sample.lit) {
      return;
    }
    const distance = Math.min(
      ...edges.map((edge) => cycleDistance(index, edge, samples.length)),
      samples.length,
    );
    if (distance > bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  if (best < 0 || bestDistance * SEARCH_STEP_MS < EDGE_MARGIN_MS) {
    throw new LandingPicturesError(
      `No moment of ${String(COMMON_PERIOD_MS)} ms has the numeric drawn and the lamp lit ` +
        `${String(EDGE_MARGIN_MS)} ms from every edge of the flash, the lamp and the seconds. ` +
        "Change D3_TURN_DELAY_MS to move the alarm against the seconds.",
    );
  }
  return best;
}

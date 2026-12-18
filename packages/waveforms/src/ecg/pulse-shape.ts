import { sampleRange, timeOfSample } from "./sample-grid.js";
import { addShape } from "./vector-buffer.js";

import type { HeartVector } from "./heart-vector.js";
import type { SampleGrid } from "./sample-grid.js";
import type { VectorBuffer } from "./vector-buffer.js";

/**
 * Number of standard deviations after which a pulse is cut off. At 5 the
 * value is 4e-6 of the amplitude, far below anything visible, and the cut
 * lies at the same absolute time whatever the window is.
 */
const CUT_OFF_SIGMAS = 5;

/** An asymmetric Gaussian pulse: a bell with its own width before and after the centre. */
export interface PulseGeometry {
  /** Session time of the peak in milliseconds. */
  readonly centreMs: number;
  /** Standard deviation of the part before the peak in milliseconds (positive). */
  readonly riseMs: number;
  /** Standard deviation of the part after the peak in milliseconds (positive). */
  readonly fallMs: number;
}

/**
 * Value of an asymmetric Gaussian pulse of height 1.
 *
 * @param pulse - Position and widths of the pulse.
 * @param timeMs - Session time in milliseconds.
 * @returns A value between 0 and 1.
 */
export function pulseValue(pulse: PulseGeometry, timeMs: number): number {
  const distance = timeMs - pulse.centreMs;
  const sigma = distance < 0 ? pulse.riseMs : pulse.fallMs;
  const ratio = distance / sigma;
  return Math.exp(-0.5 * ratio * ratio);
}

/** The samples a shape covers: `shape[i]` belongs to sample `first + i`. */
export interface ShapeRun {
  /** Index of the first sample the shape covers. */
  readonly first: number;
  /** The values of the shape (empty when the shape lies outside the window). */
  readonly shape: Float64Array;
}

/**
 * The values of a pulse of height 1 at the samples it overlaps, worked out once.
 *
 * @param grid - Times of the samples.
 * @param pulse - Position and widths of the pulse.
 * @returns The run of samples the pulse covers.
 */
export function pulseRun(grid: SampleGrid, pulse: PulseGeometry): ShapeRun {
  const range = sampleRange(
    grid,
    pulse.centreMs - CUT_OFF_SIGMAS * pulse.riseMs,
    pulse.centreMs + CUT_OFF_SIGMAS * pulse.fallMs,
  );
  const shape = Float64Array.from({ length: Math.max(0, range.end - range.first) }, (_, offset) =>
    pulseValue(pulse, timeOfSample(grid, range.first + offset)),
  );
  return { first: range.first, shape };
}

/**
 * Adds a pulse to the samples it overlaps, in the direction of a heart vector. The shape of
 * the pulse is worked out once and added to the three components.
 *
 * @param buffer - The heart vector over the window; the pulse is added to it.
 * @param grid - Times of the samples.
 * @param pulse - Position and widths of the pulse.
 * @param vector - Height of the peak in millivolts, as a heart vector.
 */
export function addPulse(
  buffer: VectorBuffer,
  grid: SampleGrid,
  pulse: PulseGeometry,
  vector: HeartVector,
): void {
  const { first, shape } = pulseRun(grid, pulse);
  addShape(buffer, first, shape, vector);
}

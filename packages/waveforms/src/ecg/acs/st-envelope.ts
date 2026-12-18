import { MAIN_T_CENTRE_MS } from "../template-data-narrow.js";

import type { StShape } from "./layer-data.js";

/**
 * The time course of the ST layer. It is a function of session time given the
 * timing of the beat, so any window gives the same values (the closed-form rule of the engine).
 */

/** The ST segment rises over the last milliseconds of the QRS and reaches its full value at the J point (`J_UPSTROKE_MS` of the measures). */
export const ST_RISE_MS = 8;

/** QT interval of the reference patient in milliseconds at a beat interval of one second: the T end of the 12-lead measures. */
export const REFERENCE_QT_MS = 396;

/** The ST layer takes at least this long after the T peak to return to 0, in milliseconds at one second (a very wide QRS). */
const MIN_FALL_MS = 40;

/** How far the convex shapes bulge and the concave shape dips at the middle of the segment, as a share of the value at J (a squared sine: no slope at J, so no step after the J point). */
const STRAIGHT_OR_CONVEX_BULGE = 0.15;
const CONVEX_BULGE = 0.25;
const CONCAVE_DIP = 0.35;

/** The share of the value at J that `upsloping` loses by the T peak, and that `horizontalOrDownsloping` gains. */
const UPSLOPING_LOSS = 0.9;
const DOWNSLOPING_GAIN = 0.35;

/** Where the ST layer lies for one beat, in session time. */
export interface StTiming {
  /** The J point: QRS onset plus the QRS duration. */
  readonly jMs: number;
  /** The peak of the template's main T pulse. */
  readonly peakMs: number;
  /** The T end, by which the layer is back at 0. */
  readonly endMs: number;
}

/**
 * Where the ST layer of a beat lies.
 *
 * @param onsetMs - Session time of the QRS onset.
 * @param qrsMs - QRS duration in milliseconds.
 * @param stretch - Stretch of the repolarisation times with the beat interval (`qtScale`).
 * @returns The J point, the T peak and the T end.
 */
export function stTimingOf(onsetMs: number, qrsMs: number, stretch: number): StTiming {
  const jMs = onsetMs + qrsMs;
  const peakMs = jMs + MAIN_T_CENTRE_MS * stretch;
  return {
    jMs,
    peakMs,
    endMs: Math.max(onsetMs + REFERENCE_QT_MS * stretch, peakMs + MIN_FALL_MS * stretch),
  };
}

/**
 * The shape between the J point and the T peak, 1 at J.
 *
 * @param shape - The shape of the segment.
 * @param position - Position between J (0) and the T peak (1).
 * @returns The factor of the value at J.
 */
function plateau(shape: StShape, position: number): number {
  const arch = Math.sin(Math.PI * position) ** 2;
  switch (shape) {
    case "straight":
      return 1;
    case "straightOrConvex":
      return 1 + STRAIGHT_OR_CONVEX_BULGE * arch;
    case "convex":
      return 1 + CONVEX_BULGE * arch;
    case "concave":
      return 1 - CONCAVE_DIP * arch;
    case "upsloping":
      return 1 - UPSLOPING_LOSS * position;
    case "horizontalOrDownsloping":
      return 1 + DOWNSLOPING_GAIN * Math.sin((Math.PI * position) / 2);
  }
}

/**
 * The value of the ST layer at the T peak, as a factor of its value at the J point.
 *
 * @param shape - The shape of the segment.
 * @returns The factor: 1 for every shape except `upsloping` (0.1) and `horizontalOrDownsloping` (1.35).
 */
export function stPeakFactor(shape: StShape): number {
  return plateau(shape, 1);
}

/**
 * The value of the ST layer at a time, as a factor of its value at the J point: 0 up to 8 ms
 * before J, a half-cosine rise to 1 at J, the shape up to the T peak and a half-cosine fall to 0 at
 * the T end.
 *
 * @param shape - The shape of the segment.
 * @param timing - Where the layer lies.
 * @param timeMs - Session time.
 * @returns The factor, 0 outside the layer.
 */
export function stValue(shape: StShape, timing: StTiming, timeMs: number): number {
  const { jMs, peakMs, endMs } = timing;
  if (timeMs <= jMs - ST_RISE_MS || timeMs >= endMs) {
    return 0;
  }
  if (timeMs < jMs) {
    return 0.5 * (1 - Math.cos((Math.PI * (timeMs - (jMs - ST_RISE_MS))) / ST_RISE_MS));
  }
  if (timeMs <= peakMs) {
    return plateau(shape, (timeMs - jMs) / (peakMs - jMs));
  }
  return plateau(shape, 1) * 0.5 * (1 + Math.cos((Math.PI * (timeMs - peakMs)) / (endMs - peakMs)));
}

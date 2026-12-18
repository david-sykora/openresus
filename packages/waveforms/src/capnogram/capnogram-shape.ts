/**
 * Shape of one breath of the capnogram as a share of the end-tidal CO2.
 * One breath of period `T` has these parts, all joined without a jump:
 *
 * - the inspiratory baseline at 0, until the exhalation starts;
 * - phase II, an S-shaped upstroke (smooth start, smooth end) from 0 to 0.9 in
 *   0.08 `T`, but at least 120 ms and at most 350 ms;
 * - phase III, the alveolar plateau: a linear rise from 0.9 to exactly 1 at the
 *   end of the exhalation, which is 0.5 `T` after the start. The upstroke ends
 *   with the slope of the plateau, so the shoulder has no corner;
 * - the downstroke from 1 to 0.1 in 0.06 `T`, but at least 100 ms and at most
 *   250 ms, which starts and ends flat at the top and leaves with a gentle slope;
 * - the foot: a rounded run-out from 0.1 to 0 within 150 ms, with no corner.
 *
 * No device document states these times; they give the capnogram a realistic shape.
 */

import { hermiteValue } from "../hermite-segment.js";

import type { HermiteSegment } from "../hermite-segment.js";

/** Share of the breath interval in which CO2 is exhaled (phases II and III), from the start of the upstroke to the start of the downstroke. */
export const EXHALATION_SHARE = 0.5;

/** Duration of the upstroke as a share of the breath interval. */
export const UPSTROKE_SHARE = 0.08;

/** Shortest upstroke in milliseconds. */
export const MIN_UPSTROKE_MS = 120;

/** Longest upstroke in milliseconds. */
export const MAX_UPSTROKE_MS = 350;

/** Duration of the downstroke (from the end-tidal value to {@link DOWNSTROKE_END_SHARE}) as a share of the breath interval. */
export const DOWNSTROKE_SHARE = 0.06;

/** Shortest downstroke in milliseconds. */
export const MIN_DOWNSTROKE_MS = 100;

/** Longest downstroke in milliseconds. */
export const MAX_DOWNSTROKE_MS = 250;

/** Value at which the downstroke ends and the rounded foot starts, as a share of the end-tidal CO2. */
export const DOWNSTROKE_END_SHARE = 0.1;

/** Duration of the rounded foot in milliseconds. */
export const FOOT_MS = 150;

/** Value at which the plateau starts, as a share of the end-tidal CO2 (the plateau rises by 1 minus this). */
export const PLATEAU_START_SHARE = 0.9;

/** The foot leaves the downstroke with this multiple of its own mean slope, so the junction has no corner and the foot stays monotone. */
const FOOT_ENTRY_SLOPE_FACTOR = 1.5;

/** Fast rates: the strokes and the foot may take this share of the breath at most, so a breath stays whole. */
const MAX_UPSTROKE_SHARE = 0.25;
const MAX_DOWNSTROKE_SHARE = 0.15;
const MAX_FOOT_SHARE = 0.2;

/** The times of one breath in milliseconds from the start of its exhalation. */
export interface BreathTimes {
  /** End of the upstroke (start of the plateau). */
  readonly upstrokeMs: number;
  /** End of the plateau (the end-tidal value, start of the downstroke). */
  readonly exhaleMs: number;
  /** Duration of the downstroke. */
  readonly downstrokeMs: number;
  /** Duration of the foot. */
  readonly footMs: number;
}

/**
 * The times of a breath.
 *
 * @param intervalMs - Length of the breath cycle in milliseconds (above 0).
 * @returns Upstroke, exhalation, downstroke and foot times.
 */
export function breathTimes(intervalMs: number): BreathTimes {
  return {
    upstrokeMs: Math.min(
      Math.max(UPSTROKE_SHARE * intervalMs, MIN_UPSTROKE_MS),
      MAX_UPSTROKE_MS,
      MAX_UPSTROKE_SHARE * intervalMs,
    ),
    exhaleMs: EXHALATION_SHARE * intervalMs,
    downstrokeMs: Math.min(
      Math.max(DOWNSTROKE_SHARE * intervalMs, MIN_DOWNSTROKE_MS),
      MAX_DOWNSTROKE_MS,
      MAX_DOWNSTROKE_SHARE * intervalMs,
    ),
    footMs: Math.min(FOOT_MS, MAX_FOOT_SHARE * intervalMs),
  };
}

/**
 * The shape of a breath.
 *
 * @param elapsedMs - Time since the start of the exhalation in milliseconds.
 * @param intervalMs - Length of the breath cycle in milliseconds (above 0).
 * @returns A value from 0 to 1; 1 only at the end of the plateau.
 */
export function breathFraction(elapsedMs: number, intervalMs: number): number {
  const { upstrokeMs, exhaleMs, downstrokeMs, footMs } = breathTimes(intervalMs);
  if (elapsedMs <= 0) {
    return 0;
  }
  const plateauSlope = (1 - PLATEAU_START_SHARE) / (exhaleMs - upstrokeMs);
  const footSlope = (-FOOT_ENTRY_SLOPE_FACTOR * DOWNSTROKE_END_SHARE) / footMs;
  const downstrokeEndMs = exhaleMs + downstrokeMs;
  const segments: readonly HermiteSegment[] = [
    {
      startMs: 0,
      endMs: upstrokeMs,
      from: { value: 0, slope: 0 },
      to: { value: PLATEAU_START_SHARE, slope: plateauSlope },
    },
    {
      startMs: upstrokeMs,
      endMs: exhaleMs,
      from: { value: PLATEAU_START_SHARE, slope: plateauSlope },
      to: { value: 1, slope: plateauSlope },
    },
    {
      startMs: exhaleMs,
      endMs: downstrokeEndMs,
      from: { value: 1, slope: 0 },
      to: { value: DOWNSTROKE_END_SHARE, slope: footSlope },
    },
    {
      startMs: downstrokeEndMs,
      endMs: downstrokeEndMs + footMs,
      from: { value: DOWNSTROKE_END_SHARE, slope: footSlope },
      to: { value: 0, slope: 0 },
    },
  ];
  const segment = segments.find((candidate) => elapsedMs < candidate.endMs);
  return segment === undefined ? 0 : hermiteValue(segment, elapsedMs);
}

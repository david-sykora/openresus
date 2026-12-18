/**
 * Shape of one pleth pulse. One beat of period `T` has these parts, all
 * joined without a jump or a corner:
 *
 * - the upstroke from the minimum (0) to the peak (1) in 0.15 `T`, but at least
 *   80 ms and at most 180 ms, a half cosine so the foot and the peak are rounded;
 * - the fall from the peak to the dicrotic notch, which lies 0.1 to 0.15 `T`
 *   after the peak at 70 to 80 % of the pulse height;
 * - the notch, a small dip of 3 to 6 % of the pulse height followed by a small
 *   rise (the dicrotic wave);
 * - a nearly linear decline from the dicrotic wave to the minimum just before
 *   the next upstroke, with no flat diastolic segment.
 *
 * They give the pleth a realistic shape; no device document states them.
 */

import { hermiteValue } from "../hermite-segment.js";

import type { HermiteSegment, Knot } from "../hermite-segment.js";

/** Parameters of a pleth pulse. Times that are shares refer to the beat length `T`. */
export interface PlethProfile {
  readonly kind: "pleth";
  /** Delay of the foot of the pulse after the QRS onset in milliseconds. */
  readonly delayMs: number;
  /** Duration of the upstroke as a share of the beat. */
  readonly riseShare: number;
  /** Shortest upstroke in milliseconds. */
  readonly minRiseMs: number;
  /** Longest upstroke in milliseconds. */
  readonly maxRiseMs: number;
  /** The upstroke may take this share of the beat at most (very fast rates). */
  readonly maxRiseBeatShare: number;
  /** Time from the peak to the notch as a share of the beat. */
  readonly notchDelayShare: number;
  /** Height of the notch (its lowest point) as a share of the pulse height. */
  readonly notchLevel: number;
  /** Rise from the notch to the top of the dicrotic wave as a share of the pulse height. */
  readonly dipDepth: number;
  /** Time from the notch to the top of the dicrotic wave as a share of the beat. */
  readonly dicroticShare: number;
  /** The decline joins its straight line this share of the remaining beat after the top of the dicrotic wave. */
  readonly joinShare: number;
  /** The foot of the pulse is rounded over this share of the beat. */
  readonly footShare: number;
}

/** The fixed times of one pulse in milliseconds from its onset. */
interface PlethTimes {
  /** Time of the peak. */
  readonly peakMs: number;
  /** Time of the notch. */
  readonly notchMs: number;
  /** Time of the top of the dicrotic wave. */
  readonly dicroticMs: number;
  /** Time at which the decline has joined its straight line. */
  readonly joinMs: number;
  /** Time at which the rounding of the foot starts. */
  readonly footMs: number;
}

function timesOf(profile: PlethProfile, intervalMs: number): PlethTimes {
  const peakMs = Math.min(
    Math.max(profile.riseShare * intervalMs, profile.minRiseMs),
    profile.maxRiseMs,
    profile.maxRiseBeatShare * intervalMs,
  );
  const notchMs = peakMs + profile.notchDelayShare * intervalMs;
  const dicroticMs = notchMs + profile.dicroticShare * intervalMs;
  return {
    peakMs,
    notchMs,
    dicroticMs,
    joinMs: dicroticMs + profile.joinShare * (intervalMs - dicroticMs),
    footMs: (1 - profile.footShare) * intervalMs,
  };
}

/** The pieces of the pulse after the peak; the pieces share their knots, so the trace has no corner. */
function fallSegments(profile: PlethProfile, intervalMs: number): readonly HermiteSegment[] {
  const times = timesOf(profile, intervalMs);
  const dicroticLevel = profile.notchLevel + profile.dipDepth;
  const slope = -dicroticLevel / (intervalMs - times.dicroticMs);
  const lineAt = (timeMs: number): Knot => ({
    value: dicroticLevel + slope * (timeMs - times.dicroticMs),
    slope,
  });
  return [
    {
      startMs: times.peakMs,
      endMs: times.notchMs,
      from: { value: 1, slope: 0 },
      to: { value: profile.notchLevel, slope: 0 },
    },
    {
      startMs: times.notchMs,
      endMs: times.dicroticMs,
      from: { value: profile.notchLevel, slope: 0 },
      to: { value: dicroticLevel, slope: 0 },
    },
    {
      startMs: times.dicroticMs,
      endMs: times.joinMs,
      from: { value: dicroticLevel, slope: 0 },
      to: lineAt(times.joinMs),
    },
    {
      startMs: times.joinMs,
      endMs: times.footMs,
      from: lineAt(times.joinMs),
      to: lineAt(times.footMs),
    },
    {
      startMs: times.footMs,
      endMs: intervalMs,
      from: lineAt(times.footMs),
      to: { value: 0, slope: 0 },
    },
  ];
}

/**
 * The shape of a pleth pulse.
 *
 * @param profile - The parameters of the pulse.
 * @param elapsedMs - Time since the onset of the pulse in milliseconds.
 * @param intervalMs - Length of the beat in milliseconds (above 0).
 * @returns A value from 0 to 1: 0 at the onset and at the end of the beat, 1 at the peak.
 */
export function plethFraction(
  profile: PlethProfile,
  elapsedMs: number,
  intervalMs: number,
): number {
  if (elapsedMs <= 0 || elapsedMs >= intervalMs) {
    return 0;
  }
  const { peakMs } = timesOf(profile, intervalMs);
  if (elapsedMs < peakMs) {
    return 0.5 * (1 - Math.cos((Math.PI * elapsedMs) / peakMs));
  }
  const segment = fallSegments(profile, intervalMs).find((piece) => elapsedMs < piece.endMs);
  return segment === undefined ? 0 : hermiteValue(segment, elapsedMs);
}

import { P_WINDOW_MS } from "./beat-measures.test-support.js";
import { relativeSamples } from "./lead-signal.test-support.js";

import type { BeatTiming, LeadSignal } from "./lead-signal.test-support.js";

/** Degrees in a half turn: converts radians to degrees. */
const HALF_TURN_DEG = 180;

/** The area of a lead over the P window (millivolt times milliseconds), the sum of the samples times the step. */
function pAreaOf(signal: LeadSignal, beat: BeatTiming, pWaveAtMs: number): number {
  const { values } = relativeSamples(signal, beat, pWaveAtMs, pWaveAtMs + P_WINDOW_MS);
  return values.reduce((sum, value) => sum + value, 0) / signal.sampleRateHz;
}

/**
 * The frontal P axis: the angle of (x, y) with x the P area of lead I and
 * y = (2 x P area of II - P area of I) / sqrt 3, over the 100 ms after the P onset (0 degrees
 * points to the left, 90 to the feet, as the frontal angle of `vectorFromAngles`).
 *
 * @param leadI - Lead I.
 * @param leadII - Lead II.
 * @param beat - The beat (the baseline is taken before its QRS).
 * @param pWaveAtMs - Session time of the P wave onset in milliseconds.
 * @returns The axis in degrees, from -180 to 180.
 */
export function frontalPAxisDeg(
  leadI: LeadSignal,
  leadII: LeadSignal,
  beat: BeatTiming,
  pWaveAtMs: number,
): number {
  const areaI = pAreaOf(leadI, beat, pWaveAtMs);
  const areaII = pAreaOf(leadII, beat, pWaveAtMs);
  const y = (2 * areaII - areaI) / Math.sqrt(3);
  return (Math.atan2(y, areaI) * HALF_TURN_DEG) / Math.PI;
}

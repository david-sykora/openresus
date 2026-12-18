import { projectOnLead, vectorFromAngles } from "./heart-vector.js";
import { timeOfSample } from "./sample-grid.js";

import type { EcgLead } from "./ecg-lead.js";
import type { SampleGrid } from "./sample-grid.js";

/** Voltage at which the amplifier saturates after a shock, in millivolts. */
export const SHOCK_RAIL_MV = 4;

/** Time the amplifier stays saturated after a shock, in milliseconds. */
export const SHOCK_SATURATION_MS = 150;

/** Time constant of the exponential recovery after the saturation, in milliseconds. */
export const SHOCK_RECOVERY_TAU_MS = 500;

/** Direction that decides the polarity of the saturation in a lead (the shock current flows along the long axis of the heart). */
export const SHOCK_VECTOR = vectorFromAngles(1, 45, 0);

/**
 * Time of the latest shock at or before a time.
 *
 * @param shockTimesMs - Shock times in milliseconds, in any order.
 * @param timeMs - Session time in milliseconds.
 * @returns The latest shock time, or `undefined` when no shock happened yet.
 */
export function latestShockBefore(
  shockTimesMs: readonly number[],
  timeMs: number,
): number | undefined {
  let latest: number | undefined;
  for (const shockMs of shockTimesMs) {
    if (shockMs <= timeMs && (latest === undefined || shockMs > latest)) {
      latest = shockMs;
    }
  }
  return latest;
}

/**
 * Applies the shock artefact to the samples of a lead. In the saturation time
 * after a shock the amplifier is at its rail whatever the signal is; then the
 * rail voltage decays exponentially and adds to the signal. The polarity of
 * the rail depends on the lead.
 *
 * @param signal - Samples in millivolts; changed in place.
 * @param grid - Times of the samples.
 * @param lead - The lead.
 * @param shockTimesMs - Session times of the shocks in milliseconds.
 */
export function applyShockArtefact(
  signal: Float64Array,
  grid: SampleGrid,
  lead: EcgLead,
  shockTimesMs: readonly number[],
): void {
  if (shockTimesMs.length === 0) {
    return;
  }
  const polarity = projectOnLead(SHOCK_VECTOR, lead) < 0 ? -1 : 1;
  signal.set(
    signal.map((value, index) => {
      const timeMs = timeOfSample(grid, index);
      const shockMs = latestShockBefore(shockTimesMs, timeMs);
      if (shockMs === undefined) {
        return value;
      }
      const sinceMs = timeMs - shockMs;
      if (sinceMs < SHOCK_SATURATION_MS) {
        return polarity * SHOCK_RAIL_MV;
      }
      const decay = Math.exp(-(sinceMs - SHOCK_SATURATION_MS) / SHOCK_RECOVERY_TAU_MS);
      return value + polarity * SHOCK_RAIL_MV * decay;
    }),
  );
}

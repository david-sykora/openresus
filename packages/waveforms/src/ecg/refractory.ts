/** Slowest pacing rate of the refractory table in pulses per minute (OQ-072). */
export const REFRACTORY_SLOWEST_PPM = 40;

/** Fastest pacing rate of the refractory table in pulses per minute (OQ-072). */
export const REFRACTORY_FASTEST_PPM = 170;

/** Refractory period at the slowest rate in milliseconds (L15-PAC-004, OQ-072). */
export const REFRACTORY_AT_SLOWEST_MS = 270;

/** Refractory period at the fastest rate in milliseconds (L15-PAC-004, OQ-072). */
export const REFRACTORY_AT_FASTEST_MS = 180;

/**
 * The refractory period of the pacer after a paced or sensed beat (L15-PAC-004, OQ-072): linear
 * from 270 ms at 40 PPM to 180 ms at 170 PPM on the effective rate, clamped to that range and
 * rounded to whole milliseconds. A rate below 40 (PAUSE divides the rate by 4) gives 270 ms.
 *
 * @param effectiveRateBpm - The effective pacing rate in pulses per minute (the set rate, or a quarter of it during PAUSE).
 * @returns The refractory period in whole milliseconds, 180 to 270.
 */
export function refractoryMsForRate(effectiveRateBpm: number): number {
  const share =
    (effectiveRateBpm - REFRACTORY_SLOWEST_PPM) / (REFRACTORY_FASTEST_PPM - REFRACTORY_SLOWEST_PPM);
  const clamped = Math.min(1, Math.max(0, share));
  return Math.round(
    REFRACTORY_AT_SLOWEST_MS + clamped * (REFRACTORY_AT_FASTEST_MS - REFRACTORY_AT_SLOWEST_MS),
  );
}

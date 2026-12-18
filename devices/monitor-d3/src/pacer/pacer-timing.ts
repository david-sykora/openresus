import { MAX_RATE_PPM, MIN_RATE_PPM } from "./pacer-model.js";

import type { PacerState } from "./pacer-model.js";

const MS_PER_MINUTE = 60_000;

/** `4:1` held makes the escape interval four times as long (D3-PAC-033). */
export const FOUR_TO_ONE_FACTOR = 4;

/** The refractory period at an effective rate of 30 ppm or less, and at 210 ppm (D3-PAC-036, OQ-2330). */
const REFRACTORY_AT_SLOWEST_MS = 300;
const REFRACTORY_AT_FASTEST_MS = 200;

/**
 * The effective pacing rate: the set rate, or a quarter of it while `4:1` is held (D3-PAC-033).
 *
 * @param rate - The set rate in ppm.
 * @param held - `4:1` is held.
 * @returns The effective rate in ppm.
 */
export function effectiveRateOf(rate: number, held: boolean): number {
  return held ? rate / FOUR_TO_ONE_FACTOR : rate;
}

/**
 * The escape interval: 60 / rate seconds, four times that with `4:1` held (D3-PAC-031, D3-PAC-033,
 * 09 "Timings"); 2000 ms at 30 ppm, 857 ms at 70 ppm, 286 ms at 210 ppm.
 *
 * @param rate - The set rate in ppm.
 * @param held - `4:1` is held.
 * @returns The interval in milliseconds, not rounded.
 */
export function escapeIntervalMs(rate: number, held: boolean): number {
  return MS_PER_MINUTE / effectiveRateOf(rate, held);
}

/**
 * The refractory period after a pulse (D3-PAC-036, OQ-2330): 300 ms at an effective rate of 30 ppm
 * or less, 200 ms at 210 ppm, linear in between and rounded to whole milliseconds; a rate above
 * 210 ppm cannot occur and gives 200 ms.
 *
 * @param rate - The set rate in ppm.
 * @param held - `4:1` is held.
 * @returns The period in whole milliseconds, 200 to 300.
 */
export function refractoryMsOf(rate: number, held: boolean): number {
  const share = (effectiveRateOf(rate, held) - MIN_RATE_PPM) / (MAX_RATE_PPM - MIN_RATE_PPM);
  const clamped = Math.min(1, Math.max(0, share));
  return Math.round(
    REFRACTORY_AT_SLOWEST_MS + clamped * (REFRACTORY_AT_FASTEST_MS - REFRACTORY_AT_SLOWEST_MS),
  );
}

/**
 * When the next pulse is due, a pure function of the state: while stopped none. `Fixed Mode`: at
 * the start for the first, then the last pulse plus the escape interval (D3-PAC-031). `Demand
 * Mode`: the later of the last sensed QRS and the last pulse plus the escape interval, at the start
 * when neither exists (D3-PAC-032). The time may lie in the past: the pulse is then due at once.
 *
 * @param state - The pacer state.
 * @returns The clock time in ms, or `undefined` while stopped.
 */
export function pulseDueMs(state: PacerState): number | undefined {
  const { running, startedAtMs, lastPulseAtMs, lastSensedAtMs } = state;
  if (!running || startedAtMs === undefined) {
    return undefined;
  }
  const interval = escapeIntervalMs(state.rate, state.held);
  if (state.mode === "fixed") {
    return lastPulseAtMs === undefined ? startedAtMs : lastPulseAtMs + interval;
  }
  const last = Math.max(
    lastPulseAtMs ?? Number.NEGATIVE_INFINITY,
    lastSensedAtMs ?? Number.NEGATIVE_INFINITY,
  );
  return Number.isFinite(last) ? last + interval : startedAtMs;
}

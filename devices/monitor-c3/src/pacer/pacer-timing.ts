import { refractoryMsForRate } from "@openresus/waveforms";

import { DEMAND_FIRST_PULSE_INTERVALS } from "./pacer-times.js";

import type { PacerState } from "./pacer-model.js";

const MS_PER_MINUTE = 60_000;

/**
 * The escape interval, 60 / frequency s (C3-PAC-036, 09 "Timings").
 *
 * @param frequency - The frequency in /min.
 * @returns The interval in milliseconds.
 */
export function escapeIntervalMs(frequency: number): number {
  return MS_PER_MINUTE / frequency;
}

/**
 * The refractory period after a pulse: the shared table applied to the set frequency, 180 to
 * 270 ms (C3-PAC-088, OQ-726).
 *
 * @param frequency - The frequency in /min.
 * @returns The period in milliseconds.
 */
export function refractoryMsOf(frequency: number): number {
  return refractoryMsForRate(frequency);
}

/**
 * When the next pulse is due while the pacer runs, `undefined` otherwise. In FIX it is one escape
 * interval after the last pulse (after the start for the first one). In DEMAND and OVERDRIVE it is
 * one escape interval after the last pulse or sensed QRS; the first pulse after a start is due two
 * escape intervals after the start, or one after the last sensed QRS when that is later
 * (C3-PAC-027, C3-PAC-031, C3-PAC-037, OQ-725).
 *
 * @param state - The state of the region.
 * @returns The time in milliseconds, which may lie in the past.
 */
export function pulseDueMs(state: PacerState): number | undefined {
  const { startedAtMs, lastPulseAtMs, lastSensedAtMs } = state;
  if (state.therapy !== "running" || startedAtMs === undefined) {
    return undefined;
  }
  const interval = escapeIntervalMs(state.frequency);
  const lastPulse = state.firstPending ? undefined : lastPulseAtMs;
  if (state.mode === "fix") {
    return (lastPulse ?? startedAtMs) + interval;
  }
  const last = Math.max(
    lastPulse ?? Number.NEGATIVE_INFINITY,
    lastSensedAtMs ?? Number.NEGATIVE_INFINITY,
  );
  return state.firstPending
    ? Math.max(startedAtMs + DEMAND_FIRST_PULSE_INTERVALS * interval, last + interval)
    : last + interval;
}

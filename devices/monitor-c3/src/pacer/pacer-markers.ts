import { STIM_FLASH_DELAY_MS, STIM_FLASH_MS } from "./pacer-times.js";
import { escapeIntervalMs } from "./pacer-timing.js";

import type { PacerState } from "./pacer-model.js";

/** `STIM` in curve field 1: hidden, between two flashes, in a flash, or steady (C3-PAC-042). */
export type StimState = "hidden" | "off" | "on" | "steady";

/** `STIM` turns steady after more than this many escape intervals without a pulse (C3-PAC-042, PA55, OQ-727). */
const STEADY_AFTER_INTERVALS = 2;

/** The pacer runs without a pulse for more than 2 escape intervals: DEMAND or OVERDRIVE inhibits the pulses (C3-PAC-040, PA55). */
function isSteady(state: PacerState, nowMs: number): boolean {
  const since = state.firstPending ? state.startedAtMs : state.lastPulseAtMs;
  return (
    since !== undefined &&
    nowMs - since > STEADY_AFTER_INTERVALS * escapeIntervalMs(state.frequency)
  );
}

/** A flash stands from `start` for 0.4 s. */
function isFlashing(startMs: number | undefined, nowMs: number): boolean {
  return startMs !== undefined && nowMs >= startMs && nowMs < startMs + STIM_FLASH_MS;
}

/**
 * The state of `STIM` at a time (C3-PAC-040, C3-PAC-042, C3-PAC-043, PA55): hidden unless the
 * pacer runs; one flash per delivered pulse from 0.1 s after it for 0.4 s; an extra flash of 0.4 s
 * at an intensity step and at the resume; steady while the pacer runs without a pulse for more than
 * 2 escape intervals, which is how DEMAND inhibition shows. It is derived from the times of the
 * pulses, so the drawing needs no timer of its own.
 *
 * @param state - The state of the region.
 * @param nowMs - The clock time.
 * @returns The state of `STIM`.
 */
export function stimOf(state: PacerState, nowMs: number): StimState {
  if (state.therapy !== "running") {
    return "hidden";
  }
  if (isSteady(state, nowMs)) {
    return "steady";
  }
  // Every delivered pulse starts its own flash, so above 120 /min the flashes overlap and STIM stays lit (C3-PAC-042).
  const pulseFlash = state.pulses.some((pulse) =>
    isFlashing(pulse.atMs + STIM_FLASH_DELAY_MS, nowMs),
  );
  return isFlashing(state.extraFlashAtMs, nowMs) || pulseFlash ? "on" : "off";
}

/**
 * The large lozenge is drawn from a delivered pulse for half the RR interval of the displayed HR
 * (C3-PAC-044).
 *
 * @param state - The state of the region.
 * @param nowMs - The clock time.
 * @returns `true` while the lozenge stands.
 */
export function lozengeOn(state: PacerState, nowMs: number): boolean {
  const { lastPulseAtMs, lozengeUntilMs } = state;
  return (
    state.therapy === "running" &&
    lastPulseAtMs !== undefined &&
    lozengeUntilMs !== undefined &&
    nowMs >= lastPulseAtMs &&
    nowMs < lozengeUntilMs
  );
}

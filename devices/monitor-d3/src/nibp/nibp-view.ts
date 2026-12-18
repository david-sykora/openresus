import { CUFF_REDRAW_MS } from "./nibp-constants.js";
import { pressureAt } from "./nibp-cuff.js";

import type { NibpModeText, NibpState } from "./nibp-model.js";
import type { NibpSettings } from "./nibp-settings.js";

/** The displayed values of a result in whole mmHg (D3-NBP-026). */
export interface NibpShown {
  readonly systolic: number;
  readonly diastolic: number;
  readonly mean: number;
}

/** What `nibpBlock` shows of the measurement at a time (D3-NBP-001 to D3-NBP-005). */
export interface NibpView {
  /** The values; `undefined` shows no value in the three positions (D3-NBP-002, D3-NBP-029, D3-NBP-041). */
  readonly shown: NibpShown | undefined;
  readonly modeText: NibpModeText;
  /** The wall clock time of the last result in milliseconds since the epoch; `undefined` shows `00:00` (D3-NBP-002). */
  readonly resultEpochMs: number | undefined;
  /** `Press the NIBP Button` shows: no result since switch-on (D3-NBP-002). */
  readonly prompt: boolean;
  /** The live cuff pressure while `Cuff` shows; `undefined` while the cuff is empty and no measurement runs (D3-NBP-003). */
  readonly cuffMmHg: number | undefined;
}

/**
 * The mode text of the block (D3-NBP-005, OQ-2437): `STAT` while STAT runs, `Auto` while `Interval`
 * is not `Manual`, `Manual` otherwise.
 *
 * @param state - The NIBP state.
 * @param settings - The NIBP settings in force.
 * @returns The mode text.
 */
export function modeTextOf(state: NibpState, settings: NibpSettings): NibpModeText {
  if (state.stat !== undefined) {
    return "stat";
  }
  return settings.interval === "manual" ? "manual" : "auto";
}

/**
 * The cuff pressure at a time: a function of the ramp and the clock (D3-NBP-003).
 *
 * @param state - The NIBP state.
 * @param nowMs - The session time.
 * @returns Whole mmHg, or `undefined` while `Cuff` does not show.
 */
export function cuffPressureOf(state: NibpState, nowMs: number): number | undefined {
  return state.phase === "idle" ? undefined : Math.round(pressureAt(state.cuff, nowMs));
}

/**
 * The block as a function of the state and the time.
 *
 * @param state - The NIBP state.
 * @param settings - The NIBP settings in force.
 * @param nowMs - The session time.
 * @param wallOffsetMs - How far the wall clock is ahead of the session clock (D3-SET-060).
 * @returns The view.
 */
export function nibpViewOf(
  state: NibpState,
  settings: NibpSettings,
  nowMs: number,
  wallOffsetMs: number,
): NibpView {
  const { lastResult } = state;
  const shown = state.dashes || lastResult === undefined ? undefined : lastResult;
  return {
    shown:
      shown === undefined
        ? undefined
        : { systolic: shown.systolic, diastolic: shown.diastolic, mean: shown.mean },
    modeText: modeTextOf(state, settings),
    resultEpochMs: lastResult === undefined ? undefined : lastResult.atMs + wallOffsetMs,
    prompt: lastResult === undefined,
    cuffMmHg: cuffPressureOf(state, nowMs),
  };
}

/**
 * The next time the cuff pressure on the screen is redrawn while `Cuff` shows: the next multiple of
 * 250 ms of the session clock, so the pressure is redrawn at least 4 times per second (D3-NBP-003).
 *
 * @param state - The NIBP state.
 * @param nowMs - The session time.
 * @returns The session time of the next redraw, or `undefined` while `Cuff` does not show.
 */
export function nextCuffRedrawMs(state: NibpState, nowMs: number): number | undefined {
  return state.phase === "idle"
    ? undefined
    : (Math.floor(nowMs / CUFF_REDRAW_MS) + 1) * CUFF_REDRAW_MS;
}

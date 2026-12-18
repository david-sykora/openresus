import { isMeasuring } from "./nibp-model.js";

import type { CycleTimeMin } from "./nibp-constants.js";
import type { NibpEnd, NibpState, NibpValues } from "./nibp-model.js";

/**
 * What the rest of the device reads from the NIBP measurement (04): whether a measurement runs,
 * whether automatic cycling is on, the status the device reports and the facts that the NIBP alarms
 * read.
 */
export interface NibpSignals {
  /** A measurement runs: the key reads `NIBP Cancel` on `quickKeyActive` (B8-SCR-058, B8-NBP-010). */
  readonly measuring: boolean;
  /** Cycling is on: the key reads `NIBP Auto Stop` on `quickKeyActive` (B8-SCR-059, B8-NBP-011). */
  readonly cycling: boolean;
  /** STAT runs: the menu button reads `Stop STAT` (B8-NBP-012, B8-NBP-053). */
  readonly stat: boolean;
}

/**
 * The NIBP signals of the device.
 *
 * @param state - The NIBP state.
 * @returns The signals.
 */
export function nibpSignalsOf(state: NibpState): NibpSignals {
  return {
    measuring: isMeasuring(state),
    cycling: state.auto !== undefined,
    stat: state.stat !== undefined,
  };
}

/** The NIBP part of the device status (B8-PWR-047). */
export interface NibpStatus {
  /** A measurement runs. */
  readonly measuring: boolean;
  /** The cycle time in minutes while NIBP Auto is on, also while STAT runs (B8-NBP-051); `null` otherwise. */
  readonly intervalMin: CycleTimeMin | null;
}

/**
 * The NIBP status the device reports.
 *
 * @param state - The NIBP state.
 * @param cycleTimeMin - The `Cycle Time` in force.
 * @returns The status.
 */
export function nibpStatusOf(state: NibpState, cycleTimeMin: CycleTimeMin): NibpStatus {
  return {
    measuring: isMeasuring(state),
    intervalMin: state.auto === undefined ? null : cycleTimeMin,
  };
}

/**
 * Whether a measurement was started since switch-on (B8-ALM-052).
 *
 * @param state - The NIBP state.
 * @returns `true` once any measurement, also one without a cuff, was started.
 */
export function nibpStartedSinceOn(state: NibpState): boolean {
  return state.started;
}

/**
 * How the last measurement ended and when (B8-ALM-073): a result, a pulseless snapshot, a failure
 * with its kind, a cancel or `Cuff loose`.
 *
 * @param state - The NIBP state.
 * @returns The end, or `undefined` before the first one.
 */
export function nibpLastEnd(state: NibpState): NibpEnd | undefined {
  return state.lastEnd;
}

/**
 * The values of the last result; they stay through failures, cancels and `Cuff loose`.
 *
 * @param state - The NIBP state.
 * @returns The values, or `undefined` before the first result.
 */
export function nibpLastResult(state: NibpState): NibpValues | undefined {
  return state.lastResult;
}

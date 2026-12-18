import type { MonitorD3NibpStatus } from "@openresus/protocol";

import { isMeasuring } from "./nibp-model.js";

import type { NibpCondition, NibpEnd, NibpResult, NibpState } from "./nibp-model.js";
import type { NibpSettings } from "./nibp-settings.js";

/**
 * What the rest of the device reads from the NIBP measurement: the status the device reports and
 * the facts for the alarm system. This module raises no alarm.
 */

/**
 * The NIBP part of the device status: whether a measurement runs and `Interval` in minutes while it
 * is not `Manual` (2.5 included), otherwise `null`.
 *
 * @param state - The NIBP state.
 * @param settings - The NIBP settings in force.
 * @returns The status.
 */
export function nibpStatusOf(state: NibpState, settings: NibpSettings): MonitorD3NibpStatus {
  return {
    measuring: isMeasuring(state),
    intervalMin: settings.interval === "manual" ? null : settings.interval,
  };
}

/** What the alarm system needs from the NIBP: `NIBP Simul`, the limit alarms and the technical alarms. */
export interface NibpFacts {
  /** A measurement runs: the alarm system holds the SpO2 alarms during it while `NIBP Simul` is on (D3-SPO-022). */
  readonly measuring: boolean;
  /** The last result, which the limit alarms of `NIBP-Sys`, `NIBP-Mean` and `NIBP-Dia` read; it stays through failures and stops. */
  readonly lastResult: NibpResult | undefined;
  /** The values show (a result since the last failure or pulseless snapshot): the limit alarms read only shown values. */
  readonly valuesShown: boolean;
  /** The active condition and its message key and start time; it stays until the next start (D3-NBP-042). */
  readonly condition: NibpCondition | undefined;
  /** How the last measurement ended. */
  readonly lastEnd: NibpEnd | undefined;
}

/**
 * The NIBP facts of the state.
 *
 * @param state - The NIBP state.
 * @returns The facts.
 */
export function nibpFactsOfState(state: NibpState): NibpFacts {
  return {
    measuring: isMeasuring(state),
    lastResult: state.lastResult,
    valuesShown: !state.dashes && state.lastResult !== undefined,
    condition: state.condition,
    lastEnd: state.lastEnd,
  };
}

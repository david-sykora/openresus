import { isStopped } from "./pacer-model.js";

import type { PacerReport, PacerState } from "./pacer-model.js";

/** What a step does about `pacingChanged`: the report to send, and the report the state remembers. */
export interface ReportDecision {
  readonly send: PacerReport | undefined;
  readonly reported: PacerReport | undefined;
}

/**
 * The values `pacingChanged` reports for a state (C3-PAC-097 to C3-PAC-099): `on` is the pacer
 * being active, `currentMa` the set intensity, `rateBpm` the set frequency also during a stop,
 * `mode` `nonDemand` for FIX and `demand` for DEMAND and OVERDRIVE, `overdrive` while OVERDRIVE is
 * selected, and `stopped` while the active pacer does not stimulate because of its state.
 *
 * @param state - The state of the region.
 * @returns The report.
 */
export function reportOf(state: PacerState): PacerReport {
  return {
    on: state.therapy !== "inactive",
    currentMa: state.intensityMa,
    rateBpm: state.frequency,
    mode: state.mode === "fix" ? "nonDemand" : "demand",
    overdrive: state.mode === "overdrive",
    stopped: isStopped(state.therapy),
  };
}

/** Whether two reports carry the same values. */
export function sameReport(first: PacerReport, second: PacerReport): boolean {
  return (
    first.on === second.on &&
    first.currentMa === second.currentMa &&
    first.rateBpm === second.rateBpm &&
    first.mode === second.mode &&
    first.overdrive === second.overdrive &&
    first.stopped === second.stopped
  );
}

/**
 * The report to send after a step, and the report to remember (C3-PAC-096): an active pacer sends
 * when it became active or a reported value changed; an inactive one sends `on: false` once, when
 * it was active before. Changes while it is inactive send nothing.
 *
 * @param state - The state after the step.
 * @returns The decision.
 */
export function nextReport(state: PacerState): ReportDecision {
  const current = reportOf(state);
  if (state.therapy === "inactive") {
    return { send: state.reported === undefined ? undefined : current, reported: undefined };
  }
  const unchanged = state.reported !== undefined && sameReport(state.reported, current);
  return { send: unchanged ? undefined : current, reported: unchanged ? state.reported : current };
}

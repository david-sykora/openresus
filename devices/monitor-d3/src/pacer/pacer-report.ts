import type { PacerMode, PacerState } from "./pacer-model.js";

/** What `pacingChanged` reports (D3-PAC-054), without the time. */
export interface PacerReport {
  readonly on: boolean;
  readonly rateBpm: number;
  readonly currentMa: number;
  readonly mode: "demand" | "nonDemand";
  readonly paused: boolean;
  readonly pauseKind: "quarterRate" | undefined;
}

/** The mode word of the protocol: `demand` for `Demand Mode`, `nonDemand` for `Fixed Mode` (D3-PAC-054, MD-14). */
export function reportedModeOf(mode: PacerMode): PacerReport["mode"] {
  return mode === "demand" ? "demand" : "nonDemand";
}

/**
 * The values `pacingChanged` reports for a state (D3-PAC-054): `on` is pacing, `rateBpm` the set
 * rate also with `4:1` held, `currentMa` the set output, `mode`, and `paused: true` with
 * `pauseKind: "quarterRate"` while `4:1` is held, else `paused: false` without a kind. The device
 * never sends `overdrive`.
 *
 * @param state - The pacer state.
 * @returns The report.
 */
export function reportOf(state: PacerState): PacerReport {
  return {
    on: state.running,
    rateBpm: state.rate,
    currentMa: state.output,
    mode: reportedModeOf(state.mode),
    paused: state.held,
    pauseKind: state.held ? "quarterRate" : undefined,
  };
}

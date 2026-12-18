import { rwavePeakMs } from "../sync/rwave.js";
import { PACER_KEPT_MS } from "./pacer-model.js";
import { refractoryMsOf } from "./pacer-timing.js";

import type { PacerState } from "./pacer-model.js";

/** A QRS complex the detection of 04 reports (D3-PAC-035): its onset, its duration and whether it is a captured paced complex. */
export interface SensedComplex {
  readonly atMs: number;
  readonly qrsMs: number;
  readonly paced: boolean;
}

/**
 * Whether the device senses a QRS complex (D3-PAC-035): only an intrinsic complex of a valid cable
 * ECG, whose onset is not in the refractory period after a pulse. A captured paced complex is not
 * sensed: its pulse restarted the escape interval already. The detection of 04 reports the complexes
 * of the shared sensing function with the device's own pacing overlay, so a beat that capture
 * suppresses is not among them.
 *
 * @param state - The pacer state.
 * @param complex - The complex.
 * @returns `true` when the complex is sensed.
 */
export function isSensed(state: PacerState, complex: SensedComplex): boolean {
  if (complex.paced || !state.conditions.ecgValid) {
    return false;
  }
  const lastPulse = state.pulses.at(-1)?.atMs;
  return (
    lastPulse === undefined || complex.atMs >= lastPulse + refractoryMsOf(state.rate, state.held)
  );
}

/**
 * A QRS complex of the server rhythm (D3-PAC-032, D3-PAC-035, D3-PAC-040): a sensed intrinsic
 * complex restarts the escape interval of `Demand Mode` and gets its R-wave marker, in both pacer
 * modes and stopped or pacing, from the entry. Anything else changes nothing.
 *
 * @param state - The pacer state.
 * @param complex - The complex.
 * @returns The state.
 */
export function senseComplex(state: PacerState, complex: SensedComplex): PacerState {
  if (!isSensed(state, complex)) {
    return state;
  }
  const peakMs = rwavePeakMs(complex.atMs, complex.qrsMs);
  return {
    ...state,
    lastSensedAtMs: Math.max(state.lastSensedAtMs ?? complex.atMs, complex.atMs),
    rwavePeaks: [...state.rwavePeaks.filter((at) => at > peakMs - PACER_KEPT_MS), peakMs],
  };
}

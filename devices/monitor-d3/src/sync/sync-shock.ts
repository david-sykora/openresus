import { finishShock } from "../therapy/shock-finish.js";
import { unchanged, withManual } from "../therapy/therapy-model.js";

import type { TherapyInput, TherapyState, TherapyStep } from "../therapy/therapy-model.js";

/** The markers of the R waves are kept this long, in ms: more than a sweep of the slowest row. */
export const RWAVE_KEEP_MS = 30_000;

/** The synchronised shock is delivered this long after the peak of the R wave, in ms (D3-SYN-013, OQ-2312). */
export const SYNC_DELAY_MS = 30;

/**
 * A press of Shock with sync on and a stored charge arms the synchronised shock (SY09,
 * D3-SYN-013): as long as the key stays held the shock is delivered at the next R wave. A press
 * that started before charge done never gets here (the charge is not stored), so it does not arm.
 *
 * @param state - The therapy.
 * @param nowMs - The clock time of the press.
 * @returns The step; nothing when sync is off, nothing is stored or an attempt is armed already.
 */
export function armShock(state: TherapyState, nowMs: number): TherapyStep {
  const { manual } = state;
  if (manual === undefined || !manual.sync.on || manual.sync.armed !== undefined) {
    return unchanged(state);
  }
  if (state.charge?.phase !== "charged") {
    return unchanged(state);
  }
  return {
    state: withManual(state, {
      ...manual,
      sync: { ...manual.sync, armed: { pressedAtMs: nowMs, deliverAtMs: undefined } },
    }),
    effects: [],
  };
}

/**
 * The release of Shock before an R wave was accepted cancels the attempt (SY11, D3-SYN-014): no
 * shock, the device stays charged. Once an R wave was accepted the delivery is committed
 * (OQ-2447).
 *
 * @param state - The therapy.
 * @returns The step.
 */
export function releaseShock(state: TherapyState): TherapyStep {
  const { manual } = state;
  if (manual?.sync.armed === undefined || manual.sync.armed.deliverAtMs !== undefined) {
    return unchanged(state);
  }
  return {
    state: withManual(state, { ...manual, sync: { ...manual.sync, armed: undefined } }),
    effects: [],
  };
}

/**
 * Delivers the armed shock at its time (SY10, D3-SYN-013, D3-SYN-016).
 *
 * @param state - The therapy.
 * @param input - The pads, the impedance and the setup.
 * @param atMs - The delivery time.
 * @returns The step; an armed attempt without a stored charge only ends.
 */
export function deliverArmed(state: TherapyState, input: TherapyInput, atMs: number): TherapyStep {
  const { manual, charge } = state;
  if (manual?.sync.armed === undefined) {
    return unchanged(state);
  }
  if (charge?.phase !== "charged") {
    return {
      state: withManual(state, { ...manual, sync: { ...manual.sync, armed: undefined } }),
      effects: [],
    };
  }
  return finishShock(state, input, charge, true, atMs);
}

/**
 * An R wave of the `wave1` source (SY14, D3-SYN-008, D3-SYN-010, D3-SYN-011, D3-SYN-013): it
 * restarts the 3 s of `R-Wave Not Detected`. An armed attempt takes the first R wave whose peak is
 * at or after the press: the shock is due 30 ms after that peak; if the detection comes later than
 * that, it is delivered at once with the time of the delivery as `at` (OQ-2446).
 *
 * @param state - The therapy.
 * @param input - The pads, the impedance and the setup.
 * @param peakMs - The clock time of the peak (the middle of the complex).
 * @param nowMs - The clock time of the detection.
 * @returns The step; nothing when sync is off.
 */
export function rwaveDetected(
  state: TherapyState,
  input: TherapyInput,
  peakMs: number,
  nowMs: number,
): TherapyStep {
  const { manual } = state;
  if (manual?.sync.on !== true) {
    return unchanged(state);
  }
  const { armed } = manual.sync;
  const takes =
    armed !== undefined && armed.deliverAtMs === undefined && peakMs >= armed.pressedAtMs;
  const sync = {
    ...manual.sync,
    lastRwaveAtMs: Math.max(manual.sync.lastRwaveAtMs ?? peakMs, peakMs),
    rwavePeaks: [...manual.sync.rwavePeaks.filter((at) => at > peakMs - RWAVE_KEEP_MS), peakMs],
    armed: takes ? { pressedAtMs: armed.pressedAtMs, deliverAtMs: peakMs + SYNC_DELAY_MS } : armed,
  };
  const next = withManual(state, { ...manual, sync });
  return takes && peakMs + SYNC_DELAY_MS <= nowMs
    ? deliverArmed(next, input, nowMs)
    : { state: next, effects: [] };
}

import { SYNC_OFF, unchanged, withManual } from "../therapy/therapy-model.js";

import type { TherapyState, TherapyStep } from "../therapy/therapy-model.js";

/**
 * Switching sync on after the confirmation (SY02, SY05, D3-SYN-002, D3-SYN-004 to D3-SYN-006,
 * D3-SYN-020): the `SYNC` box starts lit now, `syncChanged { on: true }` is sent and the alarm state
 * ends `off` through the seam (`sync.entered`). A charge stays (D3-SYN-018).
 *
 * @param state - The therapy.
 * @param nowMs - The clock time.
 * @returns The step; nothing when sync is on already or the device is not in Manual Defib mode.
 */
export function confirmSync(state: TherapyState, nowMs: number): TherapyStep {
  const { manual } = state;
  if (manual === undefined || manual.sync.on) {
    return unchanged(state);
  }
  return {
    state: withManual(state, {
      ...manual,
      sync: { ...SYNC_OFF, on: true, onAtMs: nowMs },
    }),
    effects: [
      { kind: "syncChanged", on: true, atMs: nowMs },
      { kind: "alarm", trigger: "sync.entered" },
    ],
  };
}

/**
 * Switching sync off (SY08, SY12, D3-SYN-007, D3-MAN-006, D3-SYN-020): at `Exit Sync` and at the
 * automatic end after a synchronised shock. The label, the markers and a held attempt go,
 * `syncChanged { on: false }` is sent and the alarm state follows `sync.exited`. A charge in
 * progress or stored stays, with its tones, light and auto-disarm time.
 *
 * @param state - The therapy.
 * @param nowMs - The clock time.
 * @returns The step; nothing when sync is off.
 */
export function exitSync(state: TherapyState, nowMs: number): TherapyStep {
  const { manual } = state;
  if (manual?.sync.on !== true) {
    return unchanged(state);
  }
  return {
    state: withManual(state, {
      ...manual,
      sync: SYNC_OFF,
    }),
    effects: [
      { kind: "syncChanged", on: false, atMs: nowMs },
      { kind: "alarm", trigger: "sync.exited" },
    ],
  };
}

/** The time after which `R-Wave Not Detected` shows, in ms (D3-SYN-011). */
export const NO_RWAVE_MS = 3000;

/**
 * Whether the notice `R-Wave Not Detected` shows (D3-SYN-011): sync is on and no R wave has been
 * detected for 3 s, counted from the switch-on of sync or from the peak of the last R wave.
 * `Energy Changed. Please Recharge.` has precedence in the view.
 *
 * @param state - The therapy.
 * @param nowMs - The clock time.
 * @returns `true` at 3000 ms without an R wave, not at 2999 ms.
 */
export function isRwaveMissing(state: TherapyState, nowMs: number): boolean {
  const sync = state.manual?.sync;
  if (sync?.on !== true) {
    return false;
  }
  return nowMs >= (sync.lastRwaveAtMs ?? sync.onAtMs) + NO_RWAVE_MS;
}

import type { DeviceAction } from "@openresus/protocol";

import { shockNumberAfter } from "./defibrillation-state.js";
import { sessionTimeAt } from "./session-time.js";

import type { DefibrillationState } from "./defibrillation-state.js";

/**
 * The `defibrillate` action of a shock that is delivered now (G1-DEF-010, G1-SYN-005,
 * G1-PLT-011): the selected energy, the SYNC flag of the shock, the count after it and the time.
 *
 * @param state - The state before the shock.
 * @param synchronized - Whether the shock is delivered at a QRS.
 * @param atMs - The time of the shock: the press, or the R peak of a synchronised shock.
 * @returns The action to send.
 */
export function shockActionOf(
  state: DefibrillationState,
  synchronized: boolean,
  atMs: number,
): DeviceAction {
  return {
    type: "defibrillate",
    energyJ: state.energyJ,
    synchronized,
    shockNumber: shockNumberAfter(state),
    at: sessionTimeAt(atMs),
  };
}

/**
 * The `syncChanged` action of a press of the SYNC toggle (G1-SYN-001, G1-PLT-012): the new flag,
 * with no `mode`.
 *
 * @param state - The state before the press.
 * @param atMs - The time of the press.
 * @returns The action to send.
 */
export function syncActionOf(state: DefibrillationState, atMs: number): DeviceAction {
  return { type: "syncChanged", on: !state.sync, at: sessionTimeAt(atMs) };
}

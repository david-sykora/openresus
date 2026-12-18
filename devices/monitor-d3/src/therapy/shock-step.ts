import { pressAedShock } from "../aed/aed-step.js";
import { armShock } from "../sync/sync-shock.js";
import { finishShock } from "./shock-finish.js";
import { unchanged } from "./therapy-model.js";

import type { TherapyInput, TherapyState, TherapyStep } from "./therapy-model.js";

/**
 * Whether a press of Shock acts: Manual Defib mode with a stored charge (D3-MAN-042) or the AED in
 * `aed.charged` (D3-AED-047). Pressed while charging, ready or in a timed message it does nothing and
 * plays no tone.
 *
 * @param state - The therapy.
 * @returns `true` while charged.
 */
export function canShock(state: TherapyState): boolean {
  return (
    (state.manual !== undefined || state.aed?.phase === "charged") &&
    state.charge?.phase === "charged"
  );
}

/**
 * A press of Shock (MA12, MA13, MA17, SY09, D3-MAN-042, D3-SYN-013): outside sync a stored charge is
 * delivered at the press when the impedance allows it, or refused (D3-MAN-045); with sync on it
 * arms the synchronised shock (08). While not charged nothing happens.
 *
 * @param state - The therapy.
 * @param input - The pads, the impedance and the setup.
 * @param nowMs - The clock time of the press.
 * @returns The step.
 */
export function pressShock(state: TherapyState, input: TherapyInput, nowMs: number): TherapyStep {
  const { manual, charge } = state;
  if (state.aed !== undefined) {
    return pressAedShock(state, input, nowMs);
  }
  if (manual === undefined || charge?.phase !== "charged") {
    return unchanged(state);
  }
  return manual.sync.on ? armShock(state, nowMs) : finishShock(state, input, charge, false, nowMs);
}

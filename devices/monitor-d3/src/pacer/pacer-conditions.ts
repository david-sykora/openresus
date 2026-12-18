import type { PacerConditions, PacerState } from "./pacer-model.js";

/**
 * The status the pacer window shows (D3-PAC-010 to D3-PAC-015) as the key of its catalogue text;
 * `undefined` is the empty status.
 */
export type PacerStatusKey =
  "connectPadsCable" | "applyPads" | "applyEcgElectrodes" | "pacing" | "fourToOnePacing";

/**
 * Whether the start conditions are met (09 "Conventions"): the pads cable plugged in, the pads on the
 * patient and, in `Demand Mode` only, a valid cable ECG.
 *
 * @param conditions - The conditions now.
 * @param mode - The pacer mode.
 * @returns `true` when pacing can start.
 */
export function startConditionsMet(conditions: PacerConditions, mode: PacerState["mode"]): boolean {
  return conditions.cable && conditions.pads && (mode === "fixed" || conditions.ecgValid);
}

/**
 * The text of the status line (D3-PAC-010 to D3-PAC-015): `Connect Pads Cable` wins whatever else
 * holds, then `Apply Pads`, then `Apply ECG Electrodes` (`Demand Mode` only); with the conditions
 * met it is `Pacing` or `4:1 Pacing` while pacing and empty while stopped.
 *
 * @param state - The pacer state.
 * @returns The key of the status text, or `undefined` for the empty status.
 */
export function pacerStatusOf(state: PacerState): PacerStatusKey | undefined {
  const { conditions } = state;
  if (!conditions.cable) {
    return "connectPadsCable";
  }
  if (!conditions.pads) {
    return "applyPads";
  }
  if (state.mode === "demand" && !conditions.ecgValid) {
    return "applyEcgElectrodes";
  }
  if (!state.running) {
    return undefined;
  }
  return state.held ? "fourToOnePacing" : "pacing";
}

/**
 * Whether `Start Pacing` is offered: pacing is stopped and every start condition is met (D3-PAC-026,
 * D3-PAC-027).
 *
 * @param state - The pacer state.
 * @returns `true` while the key is offered.
 */
export function canStartPacing(state: PacerState): boolean {
  return !state.running && startConditionsMet(state.conditions, state.mode);
}

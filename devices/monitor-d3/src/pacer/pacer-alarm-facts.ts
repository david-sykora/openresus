import type { PacerConditions, PacerState } from "./pacer-model.js";
import type { PacerStop } from "./pacer-stop.js";

export type { PacerStop, PacerStopCause } from "./pacer-stop.js";

/**
 * The four pacer alarm conditions of 05 (D3-ALM-085 to D3-ALM-088): `Pads Cable Off`, `Pads Off`,
 * `ECG Lead Off` of the pacer group and `Pacer Stopped Abnormally`.
 */
export type PacerAlarmId =
  "padsCableOff" | "padsOff" | "pacerEcgLeadOff" | "pacerStoppedAbnormally";

/** The ids in the order that breaks a tie of two facts of the same time. */
const ALARM_ORDER: readonly PacerAlarmId[] = [
  "padsCableOff",
  "padsOff",
  "pacerEcgLeadOff",
  "pacerStoppedAbnormally",
];

/** A pacer alarm condition that holds now, with the time of the interruption that raised it. */
export interface PacerAlarmFact {
  readonly id: PacerAlarmId;
  readonly raisedAtMs: number;
}

/** Whether the cause of the stop still holds (D3-PAC-049: each fact ends with its cause). */
function causeHolds(stop: PacerStop, conditions: PacerConditions, state: PacerState): boolean {
  switch (stop.cause) {
    case "padsCable":
      return !conditions.cable;
    case "pads":
      return !conditions.pads;
    case "ecg":
      return state.mode === "demand" && !conditions.ecgValid;
    case "user":
    case "modeLeft":
      return false;
  }
}

/** The facts the stop raised, in the order of {@link PacerAlarmId}. */
function idsOf(stop: PacerStop, causeStillHolds: boolean): readonly PacerAlarmId[] {
  switch (stop.cause) {
    case "padsCable":
      return causeStillHolds ? ["padsCableOff"] : [];
    case "pads":
      // D3-PAC-048, D3-PAC-049: `Pacer Stopped Abnormally` stays until pacing is started again.
      return causeStillHolds ? ["padsOff", "pacerStoppedAbnormally"] : ["pacerStoppedAbnormally"];
    case "ecg":
      return causeStillHolds ? ["pacerEcgLeadOff"] : [];
    case "user":
    case "modeLeft":
      return [];
  }
}

/**
 * The pacer alarm conditions that hold now (D3-PAC-045, D3-PAC-047 to D3-PAC-051): only the
 * interruption of running pacing raises one. The pads cable, the pads and the valid cable ECG end
 * their facts when they return, `pacerStoppedAbnormally` when pacing is started again. The alarm
 * system maps each id to its alarm; this module gives no level, class, text or tone.
 *
 * @param state - The pacer state.
 * @returns The facts, oldest first; ties in the order of {@link PacerAlarmId}.
 */
export function pacerAlarmFactsOf(state: PacerState): readonly PacerAlarmFact[] {
  const { lastStop } = state;
  if (lastStop === undefined) {
    return [];
  }
  const ids = idsOf(lastStop, causeHolds(lastStop, state.conditions, state));
  return ALARM_ORDER.filter((id) => ids.includes(id)).map((id) => ({
    id,
    raisedAtMs: lastStop.atMs,
  }));
}

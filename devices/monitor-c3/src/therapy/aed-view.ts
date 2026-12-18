import { entryOf } from "../lookup.js";
import { energyReachable, ownsJog } from "./aed-energy.js";

import type { AedPhase, AedState } from "./aed-model.js";

/** The texts of the instruction line of AED mode (06-aed "Panels", C3-AED-021, C3-AED-034). */
export type AedInstruction =
  | "connect"
  | "pressAnalyse"
  | "warning"
  | "doNotTouch"
  | "analysing"
  | "preShock"
  | "deliver"
  | "shockPerformed"
  | "noShock"
  | "shockAborted"
  | "cpr";

/**
 * What the areas outside the therapy region may look at in AED mode: the state, the instruction
 * and the jog symbol, whether the energy softkeys stand in the line and whether the jog dial
 * belongs to the energy.
 */
export interface AedMenuView {
  readonly phase: AedPhase;
  readonly instruction: AedInstruction;
  /** The jog-dial symbol stands before the instruction (C3-AED-021, C3-MSG-007). */
  readonly jogSymbol: boolean;
  /** `Energy`, `100` and `200` stand at the positions 2 to 4 (C3-AED-068). */
  readonly energySoftkeys: boolean;
  /** The jog dial steps the energy and a press confirms it (C3-CTL-038, C3-AED-065). */
  readonly energyOwnsJog: boolean;
}

/** The text of each state; the analysis and the charge after the decision read `Do not touch patient` unless Autostart started the analysis (C3-AED-034). */
const INSTRUCTIONS: Readonly<Record<AedPhase, AedInstruction>> = {
  connect: "connect",
  pressAnalyse: "pressAnalyse",
  autoWarning: "warning",
  analysing: "doNotTouch",
  charging: "doNotTouch",
  preShock: "preShock",
  deliverShock: "deliver",
  shockPerformed: "shockPerformed",
  noShock: "noShock",
  shockAborted: "shockAborted",
  cpr: "cpr",
};

/**
 * The text of the instruction line in a state (06-aed "Panels"): `Do not touch patient` during an
 * analysis that the Analyse key started, `Analysing heart rhythm` after the warning of Autostart,
 * and the same text while the charge completes after a shockable decision (OQ-670).
 *
 * @param aed - The state of AED mode.
 * @returns The text.
 */
export function aedInstructionOf(aed: AedState): AedInstruction {
  const text = entryOf(INSTRUCTIONS, aed.phase);
  return text === "doNotTouch" && aed.startedBy === "autostart" ? "analysing" : text;
}

/**
 * The AED part of the menu view.
 *
 * @param aed - The state of AED mode.
 * @param cableConnected - The pads are plugged into the device.
 * @param locked - `Auto energy AED` ► `Locked` is on.
 * @returns The view.
 */
export function aedMenuViewOf(
  aed: AedState,
  cableConnected: boolean,
  locked: boolean,
): AedMenuView {
  const energyOwnsJog = ownsJog(aed, cableConnected, locked);
  return {
    phase: aed.phase,
    instruction: aedInstructionOf(aed),
    jogSymbol: energyOwnsJog,
    energySoftkeys: !locked && energyReachable(aed.phase, cableConnected),
    energyOwnsJog,
  };
}

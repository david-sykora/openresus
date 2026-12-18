import { aedMenuViewOf } from "./aed-view.js";
import { isReadyPhase } from "./therapy-model.js";

import type { AedMenuView } from "./aed-view.js";
import type { ManualPhase, TherapyState } from "./therapy-model.js";

/** The texts of the instruction line of manual mode (C3-MAN-062). */
export type ManualInstruction =
  "ready" | "charging" | "connect" | "shockPerformed" | "shockAborted" | "assess" | "select";

/**
 * What the areas outside the therapy region may look at: the stage of manual mode, the instruction
 * of the panel and the jog symbol, and the cable. The hooks of the softkey line, of the
 * instruction line and of the keys read it from the menu view.
 */
export interface TherapyMenuView {
  /** The stage of manual mode; `undefined` outside manual mode. */
  readonly phase: ManualPhase | undefined;
  readonly instruction: ManualInstruction;
  /** The jog-dial symbol stands before the instruction (C3-MAN-014). */
  readonly jogSymbol: boolean;
  /** The jog dial is assigned to the energy (C3-MAN-021). */
  readonly jogOnEnergy: boolean;
  /** The pads are plugged into the device (`cableConnected`). */
  readonly cableConnected: boolean;
  /** The state of AED mode; `undefined` outside AED mode (06-aed). */
  readonly aed: AedMenuView | undefined;
}

/**
 * The instruction line text by priority, highest first: `Ready for shock` (ready, holding and the
 * abort stage), `Charging`, `Connect therapy electrodes`, the temporary texts, `Assess heart
 * rhythm`, `Select energy / Charge energy` (C3-MAN-062, OQ-705).
 *
 * @param state - The state of the region `therapy`.
 * @param cableConnected - The pads are plugged into the device.
 * @returns The text to show.
 */
export function manualInstructionOf(
  state: TherapyState,
  cableConnected: boolean,
): ManualInstruction {
  if (isReadyPhase(state.phase)) {
    return "ready";
  }
  if (state.phase === "charging") {
    return "charging";
  }
  if (!cableConnected) {
    return "connect";
  }
  if (state.note !== undefined) {
    return state.note;
  }
  return state.reminder ? "assess" : "select";
}

/**
 * The therapy part of the menu view.
 *
 * @param state - The state of the region `therapy`.
 * @param cableConnected - The pads are plugged into the device.
 * @param aedEnergyLocked - `Auto energy AED` ► `Locked` is on (C3-SET-085).
 * @returns The view.
 */
export function therapyMenuViewOf(
  state: TherapyState,
  cableConnected: boolean,
  aedEnergyLocked: boolean,
): TherapyMenuView {
  const instruction = manualInstructionOf(state, cableConnected);
  return {
    phase: state.phase,
    instruction,
    jogSymbol: state.jogOnEnergy && instruction !== "ready",
    jogOnEnergy: state.jogOnEnergy,
    cableConnected,
    aed:
      state.aed === undefined
        ? undefined
        : aedMenuViewOf(state.aed, cableConnected, aedEnergyLocked),
  };
}

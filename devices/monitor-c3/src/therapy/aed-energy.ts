import { changeAed } from "./aed-draft.js";
import { energyUnlocked } from "./aed-electrodes.js";
import { isIdlePhase } from "./aed-model.js";
import { stepEnergy } from "./energy-list.js";
import { change, emit } from "./therapy-draft.js";
import { energySelectionText } from "./therapy-log.js";

import type { AedPhase, AedState } from "./aed-model.js";
import type { ManualEnergyJ } from "./energy-list.js";
import type { Draft } from "./therapy-draft.js";
import type { TherapyInput } from "./therapy-effects.js";

/**
 * The energy can be changed in the state: in the idle states and in `aed.connect` with the pads
 * plugged in (C3-AED-065). The softkeys `Energy`, `100` and `200` stand there when the energy is
 * unlocked.
 *
 * @param phase - The state of AED mode.
 * @param cableConnected - The pads are plugged into the device.
 * @returns `true` when the energy can be selected.
 */
export function energyReachable(phase: AedPhase, cableConnected: boolean): boolean {
  return isIdlePhase(phase) || (phase === "connect" && cableConnected);
}

/**
 * The jog dial belongs to the AED energy: the selection is active, the energy is unlocked and the
 * state allows it (C3-AED-065, C3-AED-080, C3-CTL-038).
 *
 * @param aed - The state of AED mode.
 * @param cableConnected - The pads are plugged into the device.
 * @param locked - `Auto energy AED` ► `Locked` is on.
 * @returns `true` when a detent steps the energy and a press confirms it.
 */
export function ownsJog(aed: AedState, cableConnected: boolean, locked: boolean): boolean {
  return aed.energySelecting && !locked && energyReachable(aed.phase, cableConnected);
}

/** The jog dial belongs to the energy in the state of the draft and no menu holds it. */
function jogIsOnEnergy(draft: Draft, input: TherapyInput): boolean {
  const { aed } = draft.state;
  return (
    aed !== undefined &&
    !input.menuOpen &&
    ownsJog(aed, input.cableConnected, !energyUnlocked(input))
  );
}

/**
 * Softkey `Energy`: the energy selection becomes active (AE35, C3-AED-065).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function pressEnergy(draft: Draft, input: TherapyInput): Draft {
  const { aed } = draft.state;
  if (
    aed === undefined ||
    !energyUnlocked(input) ||
    !energyReachable(aed.phase, input.cableConnected)
  ) {
    return draft;
  }
  return changeAed(draft, { energySelecting: true });
}

/**
 * The AED energy changes and is logged, also when it is the same (AE36, AE37, C3-AED-067).
 *
 * @param draft - The draft.
 * @param energyJ - The new energy.
 * @returns The draft.
 */
function selectEnergy(draft: Draft, energyJ: ManualEnergyJ): Draft {
  return emit(change(draft, { aedEnergyJ: energyJ }), {
    kind: "log",
    text: energySelectionText(energyJ),
  });
}

/**
 * Softkey `100` or `200` (AE36, C3-AED-065): the energy is set at once.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @param energyJ - The energy of the softkey.
 * @returns The draft.
 */
export function pressEnergySoftkey(
  draft: Draft,
  input: TherapyInput,
  energyJ: ManualEnergyJ,
): Draft {
  const { aed } = draft.state;
  if (
    aed === undefined ||
    !energyUnlocked(input) ||
    !energyReachable(aed.phase, input.cableConnected)
  ) {
    return draft;
  }
  return selectEnergy(draft, energyJ);
}

/**
 * One detent of the jog dial on the energy (AE37, C3-AED-065): one level, no wrap; at the end of
 * the list nothing happens.
 *
 * @param draft - The draft.
 * @param delta - One detent, `1` clockwise.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function stepAedEnergyByJog(draft: Draft, delta: 1 | -1, input: TherapyInput): Draft {
  const { aedEnergyJ } = draft.state;
  if (aedEnergyJ === undefined || !jogIsOnEnergy(draft, input)) {
    return draft;
  }
  const next = stepEnergy(aedEnergyJ, delta);
  return next === undefined ? draft : selectEnergy(draft, next);
}

/**
 * A press of the jog dial confirms the energy: the box is plain and the symbol goes (AE38,
 * C3-AED-065).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function confirmAedEnergy(draft: Draft, input: TherapyInput): Draft {
  return jogIsOnEnergy(draft, input) ? changeAed(draft, { energySelecting: false }) : draft;
}

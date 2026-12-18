import type { TranslationKey } from "@openresus/i18n";

import { BLANK_LABEL } from "./softkey-label.js";

import type { AedInstruction, AedMenuView } from "../therapy/aed-view.js";
import type { InstructionText } from "./area-hooks.js";
import type { SoftkeyLabel } from "./softkey-label.js";

/** The texts of the instruction line of AED mode (06-aed "Panels"). */
const INSTRUCTION_KEYS: Readonly<Record<AedInstruction, TranslationKey>> = {
  connect: "device.monitorC3.msg.connectTherapyElectrodes",
  pressAnalyse: "device.monitorC3.msg.pressAnalyse",
  warning: "device.monitorC3.msg.doNotTouchAnalysing",
  doNotTouch: "device.monitorC3.msg.doNotTouch",
  analysing: "device.monitorC3.msg.analysingHeartRhythm",
  preShock: "device.monitorC3.msg.performPreShockCpr",
  deliver: "device.monitorC3.msg.deliverShock",
  shockPerformed: "device.monitorC3.msg.shockPerformedCpr",
  noShock: "device.monitorC3.msg.shockNotRecommended",
  shockAborted: "device.monitorC3.msg.shockAbortedCpr",
  cpr: "device.monitorC3.msg.performCpr",
};

function text(textKey: TranslationKey): SoftkeyLabel {
  return { kind: "text", textKey };
}

/** The energies of the softkeys `100` and `200` are numbers, not catalogue texts (C3-AED-068). */
function numberLabel(value: string): SoftkeyLabel {
  return { kind: "symbol", symbol: value };
}

/** `Energy`, `100` and `200` at the positions 2 to 4 are blank or labelled (C3-AED-068). */
function line(energy: boolean): readonly SoftkeyLabel[] {
  return [
    text("device.monitorC3.softkey.metronome"),
    energy ? text("device.monitorC3.softkey.energy") : BLANK_LABEL,
    energy ? numberLabel("100") : BLANK_LABEL,
    energy ? numberLabel("200") : BLANK_LABEL,
    BLANK_LABEL,
    text("device.monitorC3.softkey.connect"),
    text("device.monitorC3.softkey.cancel"),
  ];
}

/** The line with the energy softkeys, and the line without them. */
const ENERGY_LINE: readonly SoftkeyLabel[] = line(true);
const PLAIN_LINE: readonly SoftkeyLabel[] = line(false);

/**
 * The seven labels of AED mode (C3-AED-068): `Metronome`, `Energy`, `100`, `200` (only with
 * unlocked energy in `aed.connect` with the pads plugged in and in the idle states), an empty fifth
 * position, `Connect` and `Cancel` in every state.
 *
 * @param aed - The state of AED mode.
 * @returns The labels, the same list for the same view.
 */
export function aedSoftkeys(aed: AedMenuView | undefined): readonly SoftkeyLabel[] {
  return aed?.energySoftkeys === true ? ENERGY_LINE : PLAIN_LINE;
}

/**
 * The instruction line of AED mode (C3-AED-021, C3-MSG-019).
 *
 * @param aed - The state of AED mode.
 * @returns The text and whether the jog symbol stands before it; `undefined` before the state exists.
 */
export function aedInstruction(aed: AedMenuView | undefined): InstructionText | undefined {
  return aed === undefined
    ? undefined
    : { textKey: INSTRUCTION_KEYS[aed.instruction], jogSymbol: aed.jogSymbol };
}

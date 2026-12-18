import type { TranslationKey } from "@openresus/i18n";

import { BLANK_LABEL } from "./softkey-label.js";

import type { ManualInstruction, TherapyMenuView } from "../therapy/manual-instruction.js";
import type { InstructionText } from "./area-hooks.js";
import type { SoftkeyLabel } from "./softkey-label.js";
import type { SoftkeySlot } from "./softkey-menu.js";

/** The texts of the instruction line of manual mode (C3-MAN-062). */
const INSTRUCTION_KEYS: Readonly<Record<ManualInstruction, TranslationKey>> = {
  ready: "device.monitorC3.msg.readyForShock",
  charging: "device.monitorC3.msg.charging",
  connect: "device.monitorC3.msg.connectTherapyElectrodes",
  shockPerformed: "device.monitorC3.msg.shockPerformedCpr",
  shockAborted: "device.monitorC3.msg.shockAbortedManual",
  assess: "device.monitorC3.msg.assessHeartRhythm",
  select: "device.monitorC3.msg.selectChargeEnergy",
};

function text(textKey: TranslationKey): SoftkeyLabel {
  return { kind: "text", textKey };
}

/** The energies of the softkeys `100` and `200` are numbers, not catalogue texts (C3-MAN-015). */
function numberLabel(value: string): SoftkeyLabel {
  return { kind: "symbol", symbol: value };
}

function line(seventh: SoftkeyLabel): readonly SoftkeyLabel[] {
  return [
    text("device.monitorC3.softkey.metronome"),
    text("device.monitorC3.softkey.sync"),
    numberLabel("100"),
    numberLabel("200"),
    BLANK_LABEL,
    text("device.monitorC3.softkey.connect"),
    seventh,
  ];
}

/** Idle: position 7 is `Cont.CPR`. */
const IDLE_LINE: readonly SoftkeyLabel[] = line(text("device.monitorC3.softkey.contCpr"));
/** Charging, ready, holding and aborting: position 7 is `Cancel`. */
const CHARGE_LINE: readonly SoftkeyLabel[] = line(text("device.monitorC3.softkey.cancel"));

/**
 * The seven labels of manual mode (C3-MAN-015, C3-MAN-051): `Metronome`, `Sync`, `100`, `200`, an
 * empty fifth position, `Connect` and `Cont.CPR`; while charging, ready, holding and aborting
 * position 7 shows `Cancel` and the others stay.
 *
 * @param therapy - The stage of manual mode.
 * @returns The labels, the same list for the same stage.
 */
export function manualSoftkeys(therapy: TherapyMenuView): readonly SoftkeyLabel[] {
  switch (therapy.phase) {
    case "charging":
    case "ready":
    case "shockHold":
    case "syncHold":
    case "aborting":
      return CHARGE_LINE;
    case "entering":
    case "idle":
    case undefined:
      return IDLE_LINE;
  }
}

/**
 * The instruction line of manual mode (C3-MAN-014, C3-MAN-062).
 *
 * @param therapy - The stage of manual mode.
 * @returns The text and whether the jog symbol stands before it.
 */
export function manualInstruction(therapy: TherapyMenuView): InstructionText {
  return {
    textKey: INSTRUCTION_KEYS[therapy.instruction],
    jogSymbol: therapy.jogSymbol,
  };
}

/**
 * Whether a softkey changes the softkey labels in manual mode (UI35): `Cancel` while a charge is
 * held, and `100` or `200` while charging, ready or holding, where they discharge as `Cancel`.
 *
 * @param therapy - The stage of manual mode.
 * @param slot - The softkey.
 * @returns `true` when the labels change.
 */
export function manualChangesLabels(therapy: TherapyMenuView, slot: SoftkeySlot): boolean {
  const { phase } = therapy;
  const held =
    phase === "charging" || phase === "ready" || phase === "shockHold" || phase === "syncHold";
  if (slot === 3 || slot === 4) {
    return held;
  }
  return slot === 7 && (held || phase === "aborting");
}

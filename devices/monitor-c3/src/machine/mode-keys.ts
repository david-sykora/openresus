import type { MonitorC3Mode } from "@openresus/protocol";

import { isChargePhase, isIdlePhase } from "../therapy/aed-model.js";

import type { MenuView } from "../menus/area-hooks.js";
import type { TherapyMenuView } from "../therapy/manual-instruction.js";

/** The therapy keys in manual mode: Manual after the jog confirmation (MA09), Charge in the idle state with the pads plugged in (MA11), Shock in the ready stage (MA18, MA21). */
function manualKeyActs(type: string, therapy: TherapyMenuView): boolean {
  switch (type) {
    case "press.manual":
      return therapy.phase === "idle" && !therapy.jogOnEnergy;
    case "press.charge":
      return therapy.phase === "idle" && therapy.cableConnected;
    default:
      return therapy.phase === "ready";
  }
}

/** The Analyse key in AED mode acts in the idle states and the charge states (AE11, AE34); in `aed.connect`, during the warning and the analysis it has no effect (AE50). */
function aedAnalyseActs(therapy: TherapyMenuView): boolean {
  const phase = therapy.aed?.phase;
  return phase !== undefined && (isIdlePhase(phase) || isChargePhase(phase));
}

/** The keys that change or act in AED mode: Analyse as above, Shock in `aed.deliverShock` (AE23); the AED key never (AE49). */
function aedKeyActs(type: string, therapy: TherapyMenuView): boolean {
  switch (type) {
    case "press.analyse":
      return aedAnalyseActs(therapy);
    case "press.shock":
      return therapy.aed?.phase === "deliverShock";
    default:
      return type !== "press.aed";
  }
}

/** Whether a therapy or mode key has a function in the mode: AED mode, manual mode, or the modes without a therapy state. */
function therapyKeyActs(type: string, view: MenuView): boolean {
  const { mode, therapy } = view;
  if (mode === "aed") {
    return aedKeyActs(type, therapy);
  }
  if (type === "press.aed" || type === "press.analyse") {
    return true;
  }
  return mode === "manual" ? manualKeyActs(type, therapy) : type !== "press.shock";
}

/**
 * Whether a key has a function in the current state of a view, which decides whether it closes an
 * open menu first (UI31, UI36, C3-SCR-073, C3-CTL-032). The keys that change the mode, the pacer
 * key and On/Off always do. In manual mode Manual acts when the jog dial was confirmed (MA09),
 * Charge when the idle state can charge (MA11) and Shock in the ready stage (MA18, MA21, C3-MAN-042).
 * In AED mode Analyse acts in the idle and charge states (AE11, AE34), Shock in `aed.deliverShock`
 * (AE23) and the AED key never (AE49, C3-AED-003).
 *
 * @param type - The type of a key event.
 * @param view - The mode and the state of manual mode.
 * @returns `true` when the key does something in the state.
 */
export function keyActsInMode(type: string, view: MenuView): boolean {
  switch (type) {
    case "press.on":
    case "press.pacer":
      return true;
    case "press.aed":
    case "press.analyse":
    case "press.manual":
    case "press.charge":
    case "press.shock":
      return therapyKeyActs(type, view);
    case "release.monitor":
      return view.mode !== "monitoring";
    default:
      return false;
  }
}

/**
 * Whether a key changes the mode, which closes an open softkey menu without applying it (UI36).
 * Manual, Charge and Shock in manual mode act and leave the menu open (C3-MAN-028).
 *
 * @param type - The type of a key event.
 * @param mode - The mode of the device.
 * @returns `true` for a mode key that selects another mode; `press.on` opens a prompt and does not change the mode.
 */
export function keyChangesMode(type: string, mode: MonitorC3Mode): boolean {
  switch (type) {
    case "press.pacer":
      return true;
    case "press.aed":
    case "press.analyse":
      return mode !== "aed";
    case "press.manual":
    case "press.charge":
      return mode !== "manual";
    case "release.monitor":
      return mode !== "monitoring";
    default:
      return false;
  }
}

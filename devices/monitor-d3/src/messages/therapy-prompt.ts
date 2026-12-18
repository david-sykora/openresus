import { showsMonitoring } from "../aed/aed-model.js";
import { entryOf } from "../lookup.js";
import { isRwaveMissing } from "../sync/sync-step.js";

import type { AedPhase } from "../aed/aed-model.js";
import type { ManualMessageKind, TherapyState } from "../therapy/therapy-model.js";
import type { MessageKey } from "./message-catalogue.js";

/** The lines of each timed message (D3-MAN-041, D3-MAN-044, D3-MAN-045). */
const MESSAGE_KEYS: Readonly<Record<ManualMessageKind, readonly MessageKey[]>> = {
  chargeRemoved: ["chargeRemoved"],
  shockDelivered: ["shockDelivered", "energyDelivered"],
  impedanceHigh: ["impedanceTooHigh"],
};

/** The lines of the ready state: the prompt and, below the number, the notice line with its precedence (D3-MAN-013, D3-SYN-011). */
function readyKeysOf(therapy: TherapyState, nowMs: number): readonly MessageKey[] {
  if (therapy.manual?.recharge === true) {
    return ["selectEnergy", "energyChangedRecharge"];
  }
  return isRwaveMissing(therapy, nowMs) ? ["selectEnergy", "rWaveNotDetected"] : ["selectEnergy"];
}

/**
 * The keys of the Manual Defib prompt in the order they are drawn, one catalogue entry per line
 * (D3-MSG-005, D3-MSG-009, D3-MAN-012, D3-MAN-013, D3-MAN-027, D3-MAN-034, D3-MAN-041, D3-MAN-044,
 * D3-MAN-045, D3-SYN-011): a charge that is filling or stored decides first, then a timed message,
 * then the ready state with its notice line. `Energy Changed. Please Recharge.` has precedence over
 * `R-Wave Not Detected`.
 *
 * @param therapy - The therapy.
 * @param nowMs - The clock time.
 * @returns The keys; empty outside Manual Defib mode.
 */
export function manualPromptKeysOf(therapy: TherapyState, nowMs: number): readonly MessageKey[] {
  const { manual, charge } = therapy;
  if (manual === undefined) {
    return [];
  }
  if (charge !== undefined) {
    return charge.phase === "charging" ? ["chargingTo"] : ["doNotTouchPatient", "pressShockButton"];
  }
  return manual.message === undefined
    ? readyKeysOf(therapy, nowMs)
    : entryOf(MESSAGE_KEYS, manual.message.kind);
}

/** The lines of each AED state that has a fixed text (06, "AED window texts", D3-AED-014). */
const AED_KEYS: Readonly<Record<Exclude<AedPhase, "nsaMonitor">, readonly MessageKey[]>> = {
  connectCable: ["connectPadsCable"],
  applyPads: ["applyPads"],
  analyzing: ["analyzing", "doNotTouchPatient"],
  shockAdvised: ["shockAdvised", "chargingTo"],
  charging: ["shockAdvised", "chargingTo"],
  charged: ["doNotTouchPatient", "pressShockButton"],
  shockDelivered: ["shockDelivered", "energyDelivered"],
  impedanceHigh: ["impedanceTooHigh"],
  noShock: ["noShockAdvised"],
  cpr: ["paused", "ifNeededBeginCpr"],
};

/**
 * The keys of the AED prompt in the order they are drawn, one catalogue entry per line (D3-MSG-005,
 * D3-MSG-009, D3-AED-014): the text of the AED state; the first line of `nsaMonitor` alternates
 * between `No Shock Advised!` and `Monitoring` every 2 s, starting with `No Shock Advised!`
 * (D3-AED-068).
 *
 * @param therapy - The therapy.
 * @param nowMs - The clock time.
 * @returns The keys; empty outside AED mode.
 */
export function aedPromptKeysOf(therapy: TherapyState, nowMs: number): readonly MessageKey[] {
  const { aed } = therapy;
  if (aed === undefined) {
    return [];
  }
  if (aed.phase === "nsaMonitor") {
    return [showsMonitoring(aed, nowMs) ? "monitoring" : "noShockAdvised"];
  }
  return entryOf(AED_KEYS, aed.phase);
}

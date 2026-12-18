import { isDefibBatteryLow } from "../power/battery-model.js";
import { KEY_NAMES } from "./keys.js";

import type { TherapyInput, TherapyTimerName } from "../therapy/therapy-effects.js";
import type { TherapyEvent } from "../therapy/therapy-event-types.js";
import type { MachineContext } from "./context.js";
import type { KeyName } from "./keys.js";
import type { MachineEvent } from "./machine-event.js";

/** The timers of the region `therapy` by the type of their event. */
const THERAPY_TIMER_EVENTS: ReadonlyMap<string, TherapyTimerName> = new Map([
  ["timer.manualEntry", "manualEntry"],
  ["timer.charge", "charge"],
  ["timer.readyTimeout", "readyTimeout"],
  ["timer.shockHold", "shockHold"],
  ["timer.syncWindow", "syncWindow"],
  ["timer.syncDelay", "syncDelay"],
  ["timer.shockAbort", "shockAbort"],
  ["timer.instrMsg", "instrMsg"],
  ["timer.metResume", "metResume"],
  ["timer.cprSecond", "cprSecond"],
  ["timer.modeSecond", "modeSecond"],
  ["timer.autoWarning", "autoWarning"],
  ["timer.block", "block"],
  ["timer.chargeDelay", "chargeDelay"],
  ["timer.preShock", "preShock"],
  ["timer.preShockTock", "preShockTock"],
  ["timer.deliverPrompt", "deliverPrompt"],
  ["timer.internalDischarge", "internalDischarge"],
  ["timer.note", "note"],
  ["timer.aedCurves", "aedCurves"],
  ["timer.aedPanel", "aedPanel"],
]);

/** The keys by the type of their key-down event. */
const PRESS_KEYS: ReadonlyMap<string, KeyName> = new Map(
  KEY_NAMES.map((key): readonly [string, KeyName] => [`press.${key}`, key]),
);

/** The events that stand for one event of the region whatever their data. */
const FIXED_EVENTS: ReadonlyMap<string, TherapyEvent> = new Map<string, TherapyEvent>([
  ["mode.enterMonitoring", { kind: "mode", mode: "monitoring" }],
  ["mode.enterAed", { kind: "mode", mode: "aed" }],
  ["mode.enterManual", { kind: "mode", mode: "manual" }],
  ["mode.enterPacer", { kind: "mode", mode: "pacer" }],
  ["release.shock", { kind: "shockRelease" }],
  ["patient.qrs", { kind: "patient", change: "qrs" }],
  ["dial.press", { kind: "jogPress" }],
  ["patient.padsOn", { kind: "patient", change: "padsOn" }],
  ["patient.padsOff", { kind: "patient", change: "padsOff" }],
  ["patient.cableOn", { kind: "patient", change: "cableOn" }],
  ["patient.cableOff", { kind: "patient", change: "cableOff" }],
]);

/**
 * The event of the region `therapy` that a machine event stands for (13-statechart, region
 * `therapy`): the mode entries, the keys and the jog dial, the pads and the cable, the QRS and the
 * sync mode for the sync hold, the timers and the CPR interval.
 *
 * @param event - A machine event.
 * @returns The event of the region, or `undefined` for an event it does not take.
 */
export function therapyEventOf(event: MachineEvent): TherapyEvent | undefined {
  if (event.type === "dial.rotate") {
    return { kind: "jogRotate", delta: event.delta };
  }
  if (event.type === "cpr.intervalReached") {
    return { kind: "interval", k: event.k };
  }
  if (event.type === "sync.changed") {
    return { kind: "syncMode", mode: event.mode };
  }
  const key = PRESS_KEYS.get(event.type);
  if (key !== undefined) {
    return { kind: "key", key };
  }
  const timer = THERAPY_TIMER_EVENTS.get(event.type);
  return timer === undefined ? FIXED_EVENTS.get(event.type) : { kind: "timer", name: timer };
}

/**
 * What the steps of the region look at, read from the context.
 *
 * @param context - The context of the machine.
 * @returns The input of a step.
 */
export function therapyInputOf(context: MachineContext): TherapyInput {
  const { ui } = context;
  return {
    nowMs: context.clock.now(),
    setup: context.setup,
    cableConnected: context.therapyCableConnected,
    padsOn: context.patient?.attachments.pads ?? false,
    batteryLow: isDefibBatteryLow(context.slots, context.mains),
    menuOpen: ui.menu !== undefined || ui.list !== undefined || ui.softkeyMenu !== undefined,
    syncMode: context.sync.mode,
    ecgValid: context.monitoring.ecg.upperValid,
    patient: context.patient,
    decisionOverride: context.decisionOverride,
  };
}

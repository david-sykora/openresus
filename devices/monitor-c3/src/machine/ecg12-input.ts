import { isEcg12Open } from "../ecg12/index.js";
import { holdKeyOf } from "./keys.js";

import type { MachineContext } from "./context.js";
import type { MachineEvent } from "./machine-event.js";

/**
 * The inputs the open 12-lead ECG takes before any other region (13-statechart "Input routing" order 10,
 * "Softkey line resolution" order 9, "Jog-dial routing" order 1): the softkeys, the jog dial, Back,
 * the short release of Monitor and Home, and the keys of the other modes, which it passes on once
 * it has closed (DG23).
 */
const TAKEN_BY_ECG12: ReadonlySet<string> = new Set([
  "press.soft1",
  "press.soft2",
  "press.soft3",
  "press.soft4",
  "press.soft5",
  "press.soft6",
  "press.soft7",
  "dial.rotate",
  "dial.press",
  "press.back",
  "release.home",
  "release.monitor",
  "press.aed",
  "press.analyse",
  "press.manual",
  "press.charge",
  "press.pacer",
]);

/**
 * Whether an event is one that the open 12-lead ECG takes: no other region acts on it in the same step.
 * A release counts only after a short press; a hold that already showed its function does nothing
 * more (C3-CTL-054). Event, Alarm, Browser, On/Off, Shock and the held keys are not taken (UI39).
 *
 * @param context - The context of the machine.
 * @param event - The event.
 * @returns `true` while the 12-lead ECG is open and the event is one of its inputs.
 */
export function ecg12TakesInput(context: MachineContext, event: MachineEvent): boolean {
  if (!isEcg12Open(context.ecg12) || !TAKEN_BY_ECG12.has(event.type)) {
    return false;
  }
  if (!event.type.startsWith("release.")) {
    return true;
  }
  const key = holdKeyOf(event.type);
  return key !== undefined && context.ui.holdPending.includes(key);
}

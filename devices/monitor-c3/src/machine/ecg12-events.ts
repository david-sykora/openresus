import { recordIdFrom } from "@openresus/device-sdk/twelve-lead";

import { isTransmissionRunning } from "../ecg12/index.js";
import { isPacerActive } from "../pacer/pacer-model.js";
import { softkeySlotOf } from "./keys.js";
import { sessionTimeOf } from "./session-time.js";

import type { Ecg12Event, Ecg12Input, Ecg12TimerName } from "../ecg12/index.js";
import type { MachineContext } from "./context.js";
import type { MachineEvent } from "./machine-event.js";

/** The timers of the region `ecg12` by the type of their event. */
const ECG12_TIMER_EVENTS: ReadonlyMap<string, Ecg12TimerName> = new Map<string, Ecg12TimerName>([
  ["timer.ecg12Ready", "ecg12Ready"],
  ["timer.ecg12Analysis", "ecg12Analysis"],
]);

/** The keys that close the 12-lead ECG and then act as in monitoring mode (DG23). */
const MODE_KEYS: ReadonlySet<string> = new Set([
  "press.aed",
  "press.analyse",
  "press.manual",
  "press.charge",
  "press.pacer",
]);

/** The events that stand for one event of the region whatever their data. */
const FIXED_EVENTS: ReadonlyMap<string, Ecg12Event> = new Map<string, Ecg12Event>([
  ["dial.press", { kind: "jogPress" }],
  ["press.back", { kind: "back" }],
  ["release.home", { kind: "close" }],
  ["release.monitor", { kind: "close" }],
  ["pacer.start", { kind: "pacerStart" }],
]);

/**
 * The event of the region `ecg12` that a machine event stands for (13-statechart, region `ecg12`):
 * the softkeys, the jog dial, Back, the short release of Monitor and Home, the keys of the other
 * modes, the start of the pacer and the two timers.
 *
 * @param event - A machine event.
 * @returns The event of the region, or `undefined` for an event it does not take.
 */
export function ecg12EventOf(event: MachineEvent): Ecg12Event | undefined {
  const slot = softkeySlotOf(event.type);
  if (slot !== undefined) {
    return { kind: "softkey", slot };
  }
  if (event.type === "dial.rotate") {
    return { kind: "jogRotate", delta: event.delta };
  }
  if (MODE_KEYS.has(event.type)) {
    return { kind: "modeKey" };
  }
  const timer = ECG12_TIMER_EVENTS.get(event.type);
  return timer === undefined ? FIXED_EVENTS.get(event.type) : { kind: "timer", name: timer };
}

/**
 * What the steps of the region look at, read from the context: the session clock time in whole
 * milliseconds (C3-L12-026, C3-L12-032), whether the pacer is active (DG02) and the source of the
 * record ids, a fork of the device `Rng` (C3-L12-032).
 *
 * @param context - The context of the machine.
 * @returns The input of a step.
 */
export function ecg12InputOf(context: MachineContext): Ecg12Input {
  return {
    nowMs: sessionTimeOf(context.clock),
    pacerActive: isPacerActive(context.pacer),
    newReportId: () => recordIdFrom(context.ecg12Ids),
    destinations: context.setup.telemetry.destinations,
    defaultDestination: context.setup.telemetry.defaultDestination,
    transmissionRunning: isTransmissionRunning(context.ecg12Send),
  };
}

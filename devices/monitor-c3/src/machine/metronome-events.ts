import {
  METRONOME_MENU_ID,
  VOLUME_ENTRY_ID,
  selectionOfEntry,
} from "../metronome/metronome-menu.js";

import type { MetronomeInput, MetronomeTimerName } from "../metronome/metronome-effects.js";
import type { MetronomeEvent } from "../metronome/metronome-step.js";
import type { MachineContext } from "./context.js";
import type { MachineEvent } from "./machine-event.js";

/** The timers of the region `metronome` by the type of their event. */
const METRONOME_TIMER_EVENTS: ReadonlyMap<string, MetronomeTimerName> = new Map([
  ["timer.tock", "tock"],
  ["timer.ventilation", "ventilation"],
  ["timer.ventCue", "ventCue"],
]);

/** The events that stand for one event of the region whatever their data. */
const FIXED_EVENTS: ReadonlyMap<string, MetronomeEvent> = new Map<string, MetronomeEvent>([
  ["manual.entered", { kind: "manualEntered" }],
  // CP23: AED mode was entered, from any mode (C3-AED-060, C3-CPR-018).
  ["mode.enterAed", { kind: "aedEntered" }],
  ["metronome.pause", { kind: "pause" }],
  ["metronome.resume", { kind: "resume" }],
  ["metronome.stop", { kind: "stop" }],
  // CP20: pacer mode switches the metronome off wherever the mode was entered from (C3-CPR-017).
  ["mode.enterPacer", { kind: "stop" }],
  // CP20: `Metr. off` (C3-CPR-023); the guard of the region checks the label.
  ["press.soft7", { kind: "stop" }],
]);

/**
 * The event of the region `metronome` that a machine event stands for (13-statechart, region
 * `metronome`): the mode and the volume of its menu, the signals of the other regions, the pacer
 * entry, `Metr. off` and the timers.
 *
 * @param event - A machine event.
 * @returns The event of the region, or `undefined` for an event it does not take.
 */
export function metronomeEventOf(event: MachineEvent): MetronomeEvent | undefined {
  if (event.type === "softkeyMenu.apply" && event.menuId === METRONOME_MENU_ID) {
    const selection = selectionOfEntry(event.entryId);
    return selection === undefined ? undefined : { kind: "select", selection };
  }
  if (
    event.type === "softkeyMenu.number" &&
    event.menuId === METRONOME_MENU_ID &&
    event.entryId === VOLUME_ENTRY_ID
  ) {
    return { kind: "volume", n: event.value };
  }
  const timer = METRONOME_TIMER_EVENTS.get(event.type);
  return timer === undefined ? FIXED_EVENTS.get(event.type) : { kind: "timer", name: timer };
}

/**
 * What the steps of the region look at, read from the context.
 *
 * @param context - The context of the machine.
 * @returns The input of a step.
 */
export function metronomeInputOf(context: MachineContext): MetronomeInput {
  return { setup: context.setup };
}

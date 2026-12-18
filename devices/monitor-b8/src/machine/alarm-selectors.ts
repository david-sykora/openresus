import { nextDisplayEdgeMs, iconSlotOf, EMPTY_ICON_SLOT_MODEL } from "../alarm/alarm-display.js";
import { alarmFactsOf } from "../alarm/alarm-facts.js";
import { rankedAlarmsOf } from "../alarm/alarm-list.js";
import { NO_ALARM_SIGNALS, alarmSignalsOf, alarmToneSignalsOf } from "../alarm/alarm-signals.js";
import { NO_WINDOW_ALARMS, windowAlarmsOf } from "../alarm/alarm-window-signals.js";
import { NO_DISPLAYED_VALUES, displayedValuesOf } from "../alarm/displayed-values.js";

import type { IconSlotModel } from "../alarm/alarm-display.js";
import type { AlarmSignals, AlarmToneSignals } from "../alarm/alarm-signals.js";
import type { WindowAlarms } from "../alarm/alarm-window-signals.js";
import type { DisplayedValues } from "../alarm/displayed-values.js";
import type { MachineSnapshot } from "./selectors.js";

/**
 * The alarm signals of the device at a time: none outside `on` (B8-ALM-200, B8-ALM-202,
 * B8-SND-018), the signals of the alarm system inside it.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The clock time as the screen reads it.
 * @returns The signals.
 */
export function alarmSignalsFor(snapshot: MachineSnapshot, nowMs: number): AlarmSignals {
  return snapshot.matches("on")
    ? alarmSignalsOf(snapshot.context.alarms, snapshot.context.settings, nowMs)
    : NO_ALARM_SIGNALS;
}

/**
 * What the sound engine reads: no alarm tone outside `on` (B8-SND-018), the tone signals of the
 * alarm system inside it.
 *
 * @param snapshot - The state of the machine.
 * @returns The tone signals.
 */
export function alarmToneSignalsFor(snapshot: MachineSnapshot): AlarmToneSignals {
  return snapshot.matches("on")
    ? alarmToneSignalsOf(snapshot.context.alarms, snapshot.context.settings)
    : NO_ALARM_SIGNALS;
}

/**
 * Whether the audio pause key is yellow (B8-ALM-106): an alarm is active, acknowledged, latched or
 * deactivated. A function of the state only, so the key does not change with the screen tick.
 *
 * @param snapshot - The state of the machine.
 * @returns `true` for the yellow key.
 */
export function audioPauseKeyYellowOf(snapshot: MachineSnapshot): boolean {
  return snapshot.matches("on") && rankedAlarmsOf(snapshot.context.alarms).length > 0;
}

/**
 * The icon slot of the alarm area (B8-ALM-089); empty outside `on`.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The clock time as the screen reads it.
 * @returns The slot.
 */
export function iconSlotFor(snapshot: MachineSnapshot, nowMs: number): IconSlotModel {
  return snapshot.matches("on")
    ? iconSlotOf(snapshot.context.alarms, snapshot.context.settings, nowMs)
    : EMPTY_ICON_SLOT_MODEL;
}

/**
 * The alarm boxes of the parameter windows (B8-ALM-090 to B8-ALM-095); none outside `on`.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The clock time as the screen reads it.
 * @returns The box of every numeric.
 */
export function windowAlarmsFor(snapshot: MachineSnapshot, nowMs: number): WindowAlarms {
  return snapshot.matches("on")
    ? windowAlarmsOf(rankedAlarmsOf(snapshot.context.alarms), nowMs)
    : NO_WINDOW_ALARMS;
}

/**
 * The next time the screen must be drawn again because of the alarms alone: the countdown or a
 * flash (B8-ALM-091, B8-ALM-131); `undefined` outside `on` and while nothing changes by itself.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The clock time.
 * @returns A time after `nowMs`, or `undefined`.
 */
export function alarmDisplayEdgeOf(snapshot: MachineSnapshot, nowMs: number): number | undefined {
  return snapshot.matches("on") ? nextDisplayEdgeMs(snapshot.context.alarms, nowMs) : undefined;
}

/**
 * The values as the windows display them at a time, for the value lines and markers of the alarm
 * pages (B8-ALM-163, B8-ALM-181, B8-ALM-182): none outside `on`.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The clock time as the screen reads it.
 * @returns The displayed values; `undefined` for a value that shows dashes.
 */
export function displayedValuesFor(snapshot: MachineSnapshot, nowMs: number): DisplayedValues {
  return snapshot.matches("on")
    ? displayedValuesOf(alarmFactsOf(snapshot.context, nowMs))
    : NO_DISPLAYED_VALUES;
}

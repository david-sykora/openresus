import { blinkPhase } from "@openresus/device-sdk/alarms";

import type { AlarmLevel } from "./alarm-catalogue.js";
import type { AlarmPresentation, PresentedAlarm } from "./alarm-presentation.js";
import type { AlarmStateName } from "./alarm-state.js";

/** The lamp flashes high for 250 ms on and 250 ms off (D3-ALM-111, OQ-2207). */
export const ALARM_LAMP_HIGH_ON_MS = 250;
export const ALARM_LAMP_HIGH_OFF_MS = 250;
/** The lamp flashes medium for 800 ms on and 800 ms off (D3-ALM-111, OQ-2207). */
export const ALARM_LAMP_MEDIUM_ON_MS = 800;
export const ALARM_LAMP_MEDIUM_OFF_MS = 800;

/** The colour of the alarm lamp: unlit, or lit red or yellow (D3-CTL-070). */
export type LampColour = "none" | "red" | "yellow";

/** What the lamp shows at one instant. */
export interface LampLook {
  readonly colour: LampColour;
  readonly flashing: boolean;
}

/** The level the lamp has and the session time at which it took it (D3-ALM-111). */
export interface LampMemory {
  readonly level: AlarmLevel | undefined;
  readonly sinceMs: number;
}

/** The alarm state and the session time at which it began (the reminder of D3-ALM-127 counts from it). */
export interface StateMemory {
  readonly name: AlarmStateName | undefined;
  readonly sinceMs: number;
}

/**
 * What the alarm signals remember between two events: the level of the lamp and the alarm state,
 * each with the time it began. A level that stays does not restart its flash phase; a new level
 * starts its on phase in that frame (D3-ALM-111).
 */
export interface AlarmSignalsMemory {
  readonly lamp: LampMemory;
  readonly state: StateMemory;
}

/** Nothing remembered: no alarm system runs. */
export const FRESH_ALARM_SIGNALS: AlarmSignalsMemory = {
  lamp: { level: undefined, sinceMs: 0 },
  state: { name: undefined, sinceMs: 0 },
};

/**
 * Whether an alarm has a lamp share (D3-ALM-112): a presented alarm that is not a prompt. Active and
 * latched physiological alarms and those acknowledged by `Alarm Reset` count while the state
 * presents them; an active or class C acknowledged technical alarm in every state; every special
 * alarm that is presented; a cleared class A or B alarm has none.
 *
 * @param alarm - The alarm of the presentation.
 * @returns `true` when the alarm drives the lamp.
 */
export function hasLampShare(alarm: PresentedAlarm): boolean {
  return alarm.presented && !alarm.prompt;
}

/**
 * The level of the lamp (D3-ALM-110): the highest level among the alarms with a lamp share.
 *
 * @param presentation - The presentation of the alarms.
 * @returns The level, or `undefined` for an unlit lamp.
 */
export function lampLevelOf(presentation: AlarmPresentation): AlarmLevel | undefined {
  const levels = presentation.alarms.filter(hasLampShare).map((alarm) => alarm.priority);
  if (levels.includes("high")) {
    return "high";
  }
  return levels.includes("medium") ? "medium" : levels.includes("low") ? "low" : undefined;
}

/**
 * The memory after an event: the same object while nothing changed, so a guard that compares by
 * identity ends its loop.
 *
 * @param memory - The memory now.
 * @param presentation - The presentation of the alarms.
 * @param runs - The alarm system runs (the lamp test is over and the device is on).
 * @param nowMs - The session time of the event.
 * @returns The memory the presentation asks for.
 */
export function signalsMemoryAfter(
  memory: AlarmSignalsMemory,
  presentation: AlarmPresentation,
  runs: boolean,
  nowMs: number,
): AlarmSignalsMemory {
  const level = lampLevelOf(presentation);
  const name = runs ? presentation.state : undefined;
  if (memory.lamp.level === level && memory.state.name === name) {
    return memory;
  }
  return {
    lamp: memory.lamp.level === level ? memory.lamp : { level, sinceMs: nowMs },
    state: memory.state.name === name ? memory.state : { name, sinceMs: nowMs },
  };
}

/** The flash of a level: its on and off time, or `undefined` for a steady level. */
function flashOf(level: AlarmLevel): readonly [number, number] | undefined {
  switch (level) {
    case "high":
      return [ALARM_LAMP_HIGH_ON_MS, ALARM_LAMP_HIGH_OFF_MS];
    case "medium":
      return [ALARM_LAMP_MEDIUM_ON_MS, ALARM_LAMP_MEDIUM_OFF_MS];
    case "low":
      return undefined;
  }
}

/**
 * The colour of the lamp at a time (D3-ALM-110, D3-ALM-111): red for high, yellow for medium and
 * low; high and medium flash from the time the lamp took the level, low is steady.
 *
 * @param memory - The lamp memory.
 * @param nowMs - The session clock.
 * @returns The colour and whether the lamp flashes.
 */
export function lampAt(memory: LampMemory, nowMs: number): LampLook {
  if (memory.level === undefined) {
    return { colour: "none", flashing: false };
  }
  const flash = flashOf(memory.level);
  const colour = memory.level === "high" ? "red" : "yellow";
  if (flash === undefined) {
    return { colour, flashing: false };
  }
  return {
    colour: blinkPhase(flash[0], flash[1], memory.sinceMs, nowMs) ? colour : "none",
    flashing: true,
  };
}

/**
 * The next edge of a blink that is on for `onMs` and off for `offMs` from `startedAtMs` (the phase
 * `blinkPhase` of the SDK computes): the end of the on phase while it is on, the start of the next
 * cycle while it is off.
 *
 * @param onMs - The on time.
 * @param offMs - The off time.
 * @param startedAtMs - The time the blink began (on).
 * @param nowMs - The clock; not before `startedAtMs`.
 * @returns The first edge after `nowMs`.
 */
export function nextBlinkEdgeMs(
  onMs: number,
  offMs: number,
  startedAtMs: number,
  nowMs: number,
): number {
  const cycleMs = onMs + offMs;
  const cycleStartMs = startedAtMs + Math.floor((nowMs - startedAtMs) / cycleMs) * cycleMs;
  return nowMs < cycleStartMs + onMs ? cycleStartMs + onMs : cycleStartMs + cycleMs;
}

/**
 * The next time the lamp changes its phase.
 *
 * @param memory - The lamp memory.
 * @param nowMs - The session clock.
 * @returns A time after `nowMs`, or `undefined` for an unlit or steady lamp.
 */
export function nextLampEdgeMs(memory: LampMemory, nowMs: number): number | undefined {
  const flash = memory.level === undefined ? undefined : flashOf(memory.level);
  if (flash === undefined) {
    return undefined;
  }
  if (nowMs < memory.sinceMs) {
    return memory.sinceMs;
  }
  return nextBlinkEdgeMs(flash[0], flash[1], memory.sinceMs, nowMs);
}

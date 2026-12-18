import { specOfAlarm } from "./alarm-catalogue.js";

import type { AlarmLevel } from "./alarm-catalogue.js";
import type { AlarmPresentation, PresentedAlarm } from "./alarm-presentation.js";

/** Each message of an area shows for 2000 ms (D3-ALM-091, OQ-2205). */
export const ALARM_MESSAGE_CYCLE_MS = 2000;

/** One minute: the pause text counts whole minutes (D3-ALM-097). */
const MINUTE_MS = 60_000;

/** The two alarm areas. */
export type AlarmAreaName = "phys" | "tech";

/** The four alarm status symbols (D3-SCR-024, D3-ALM-100). */
export type AlarmStatusKind = "alarmOff" | "alarmPause" | "audioOff" | "alarmReset";

/**
 * The messages of an area in the order of the selector (D3-ALM-090, D3-ALM-091): physiological
 * messages after the exclusive rule, technical and special messages of the technical area; an alarm
 * without a message text is left out.
 *
 * @param presentation - The presentation of the alarms.
 * @param area - The area.
 * @returns The alarms that have a message in the area, ranked.
 */
export function areaListOf(
  presentation: AlarmPresentation,
  area: AlarmAreaName,
): readonly PresentedAlarm[] {
  return presentation.alarms.filter((alarm) =>
    area === "phys"
      ? alarm.kind === "phys" && alarm.inPhysArea && alarm.messageKey !== undefined
      : alarm.kind !== "phys" &&
        alarm.presented &&
        alarm.messageKey !== undefined &&
        specOfAlarm(alarm.id).area === "tech",
  );
}

/**
 * The message an area shows at a time (D3-ALM-091): one at a time, each for 2000 ms in turn from the
 * start of the session clock; a message that ends leaves the list in the frame it ends and a new one
 * joins at its rank.
 *
 * @param list - The messages of the area, ranked.
 * @param nowMs - The session clock.
 * @returns The message, or `undefined` for an empty area.
 */
export function shownAlarmOf(
  list: readonly PresentedAlarm[],
  nowMs: number,
): PresentedAlarm | undefined {
  if (list.length === 0) {
    return undefined;
  }
  return list.at(Math.floor(Math.max(0, nowMs) / ALARM_MESSAGE_CYCLE_MS) % list.length);
}

/**
 * The next time the message of an area turns.
 *
 * @param list - The messages of the area.
 * @param nowMs - The session clock.
 * @returns The time, or `undefined` while the area has less than two messages.
 */
export function nextTurnMs(list: readonly PresentedAlarm[], nowMs: number): number | undefined {
  return list.length < 2
    ? undefined
    : (Math.floor(Math.max(0, nowMs) / ALARM_MESSAGE_CYCLE_MS) + 1) * ALARM_MESSAGE_CYCLE_MS;
}

/** The level marks before a physiological message (D3-ALM-092). */
export function levelMarksOf(level: AlarmLevel): string {
  return level === "high" ? "***" : level === "medium" ? "**" : "*";
}

/** The level of the box of an alarm: a special alarm shows the high fill (D3-ALM-093). */
export function boxLevelOf(alarm: PresentedAlarm): AlarmLevel {
  return alarm.kind === "special" ? "high" : alarm.priority;
}

/**
 * The remaining pause as the text counts it: whole minutes rounded up (D3-ALM-097, OQ-2210).
 *
 * @param remainingMs - The time left.
 * @returns The minutes, at least 1.
 */
export function pauseMinutesOf(remainingMs: number): number {
  return Math.max(1, Math.ceil(remainingMs / MINUTE_MS));
}

/**
 * The next time the pause text changes: when the remaining time falls to a whole minute (the end of
 * the pause is an event of the machine).
 *
 * @param presentation - The presentation of the alarms.
 * @param nowMs - The session clock.
 * @returns The time after `nowMs`, or `undefined` when the text does not change by itself.
 */
export function nextPauseTextEdgeMs(
  presentation: AlarmPresentation,
  nowMs: number,
): number | undefined {
  const { pause } = presentation;
  if (presentation.state !== "paused" || !pause.running) {
    return undefined;
  }
  const minutes = pauseMinutesOf(pause.remainingMs);
  return minutes < 2 ? undefined : nowMs + pause.remainingMs - (minutes - 1) * MINUTE_MS;
}

/**
 * The alarm status symbol (D3-ALM-100 to D3-ALM-102): the first of alarm off, alarm pause, audio
 * off and alarm reset that applies.
 *
 * @param presentation - The presentation of the alarms.
 * @returns The symbol, or `undefined` for an empty region.
 */
export function statusSymbolOf(presentation: AlarmPresentation): AlarmStatusKind | undefined {
  if (presentation.state === "off") {
    return "alarmOff";
  }
  if (presentation.state === "paused") {
    return "alarmPause";
  }
  if (presentation.state === "audioOff") {
    return "audioOff";
  }
  return presentation.resetPending ? "alarmReset" : undefined;
}

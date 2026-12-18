import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { nextFlashEdgeMs } from "./alarm-flash.js";
import { rankedAlarmsOf } from "./alarm-list.js";
import { nextWindowEdgeMs, decisiveOf } from "./alarm-window-signals.js";
import { countdownText, isRunning, nextCountdownEdgeMs } from "./audio-pause.js";

import type { AlarmsState } from "./alarm-model.js";
import type { AudioOffGroup } from "./audio-off-groups.js";

/** What the icon slot of the alarm area shows (B8-ALM-089, B8-SCR-019). */
export interface IconSlotModel {
  /** The pause indicator while a pause runs, else the audio-off indicator while a group is selected; `undefined` for an empty slot. */
  readonly icon: "paused" | "off" | undefined;
  /** The remaining time `m:ss` of the pause (B8-ALM-131). */
  readonly countdown: string | undefined;
  /** The selected group, whose text stands below the audio-off indicator (B8-ALM-089). */
  readonly group: Exclude<AudioOffGroup, "none"> | undefined;
}

/** The slot of a device without an audio state. */
export const EMPTY_ICON_SLOT_MODEL: IconSlotModel = {
  icon: undefined,
  countdown: undefined,
  group: undefined,
};

/**
 * The icon slot (B8-ALM-089, OQ-1253): the pause indicator with the countdown while a pause runs;
 * else the audio-off indicator with the group text while a group is selected; else empty. The pause
 * indicator wins when both apply.
 *
 * @param alarms - The alarms.
 * @param settings - The settings in force.
 * @param nowMs - The time of the clock.
 * @returns The slot.
 */
export function iconSlotOf(
  alarms: AlarmsState,
  settings: MonitorB8SetupProfile,
  nowMs: number,
): IconSlotModel {
  const { pause } = alarms.audio;
  const group = settings.alarms.audioOffGroup;
  if (isRunning(pause)) {
    return { icon: "paused", countdown: countdownText(pause, nowMs), group: undefined };
  }
  return group === "none" ? EMPTY_ICON_SLOT_MODEL : { icon: "off", countdown: undefined, group };
}

/**
 * The next time something the alarm system draws changes by the passing of time and not by an event:
 * the countdown (every second), the flash of a window box and the flash of the alarm light
 * (B8-ALM-091, B8-ALM-131).
 *
 * @param alarms - The alarms.
 * @param nowMs - The time of the clock.
 * @returns A time after `nowMs`, or `undefined` while nothing changes.
 */
export function nextDisplayEdgeMs(alarms: AlarmsState, nowMs: number): number | undefined {
  const ranked = rankedAlarmsOf(alarms);
  const lit = decisiveOf(
    ranked.filter((alarm) => alarm.status === "active" || alarm.status === "latched"),
  );
  const edges = [
    nextCountdownEdgeMs(alarms.audio.pause, nowMs),
    nextWindowEdgeMs(ranked, nowMs),
    lit === undefined ? undefined : nextFlashEdgeMs(lit.priority, lit.startedAtMs, nowMs),
  ].filter((edge): edge is number => edge !== undefined);
  return edges.length === 0 ? undefined : Math.min(...edges);
}

import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { flashIsOn } from "./alarm-flash.js";
import { areaEntriesOf, rankedAlarmsOf } from "./alarm-list.js";
import { decisiveOf } from "./alarm-window-signals.js";
import { highestAudible } from "./audibility.js";
import { isRunning } from "./audio-pause.js";

import type { AlarmAreaEntry } from "../messages/message-model.js";
import type { FixedPriority } from "./alarm-catalogue.js";
import type { RankedAlarm } from "./alarm-list.js";
import type { AlarmsState } from "./alarm-model.js";

/** The colour of the right part of the alarm light (B8-ALM-100). */
export type AlarmLightColour = "red" | "yellow" | "blue";

/**
 * What the rest of the device reads from the alarm system (05): the highest audible alarm priority,
 * the lights, the colour of the audio pause key and the alarm area entries.
 */
export interface AlarmSignals {
  /** The highest priority among the audible alarms (B8-SND-004). */
  readonly highestAudible: FixedPriority | undefined;
  /** An audio pause runs and no alarm breaks through it, so no alarm tone sounds (B8-SND-008). */
  readonly audioPaused: boolean;
  /** How many low-priority alarms became audible so far (B8-SND-006). */
  readonly lowOnsets: number;
  /** How many reminder triggers there were so far (B8-SND-009). */
  readonly reminderTriggers: number;
  /** The colour the right part of the alarm light shows at this instant, `undefined` when dark (B8-CTL-052). */
  readonly rightLight: AlarmLightColour | undefined;
  /** The left part of the alarm light is lit blue: the alarm audio is paused or off (B8-CTL-053). */
  readonly leftLight: boolean;
  /** The audio pause key has the yellow background (B8-ALM-106). */
  readonly audioPauseKeyYellow: boolean;
  /** The alarms of the alarm area in the order of 05 (B8-MSG-002). */
  readonly areaEntries: readonly AlarmAreaEntry[];
}

/** The signals the sound engine needs, which do not depend on the time (B8-SND-004 to B8-SND-009). */
export type AlarmToneSignals = Pick<
  AlarmSignals,
  "highestAudible" | "audioPaused" | "lowOnsets" | "reminderTriggers"
>;

/** The signals while no alarm system runs: switched off, standby, starting, power failure (B8-ALM-200, B8-ALM-202, B8-SND-018). */
export const NO_ALARM_SIGNALS: AlarmSignals = {
  highestAudible: undefined,
  audioPaused: false,
  lowOnsets: 0,
  reminderTriggers: 0,
  rightLight: undefined,
  leftLight: false,
  audioPauseKeyYellow: false,
  areaEntries: [],
};

/** The colour of the right part of the light by the highest priority (B8-ALM-100). */
const LIGHT_COLOURS: Readonly<Record<FixedPriority, AlarmLightColour>> = {
  high: "red",
  medium: "yellow",
  low: "blue",
};

/** The alarms that drive the right part of the alarm light: active and latched ones (B8-ALM-100, B8-ALM-105). */
function drivesLight(alarm: RankedAlarm): boolean {
  return alarm.status === "active" || alarm.status === "latched";
}

/**
 * The colour of the right part of the light at a time (B8-ALM-100, B8-ALM-101, B8-ALM-104): the
 * highest priority among the active and latched alarms, flashing for high and medium with the
 * period and phase of the window boxes (the phase starts at the oldest alarm of that priority,
 * OQ-1469) and steady for low; dark in the off phase and without such an alarm.
 *
 * @param alarms - The ranked alarms.
 * @param nowMs - The time of the clock.
 * @returns The colour, or `undefined` when the part is dark.
 */
export function rightLightOf(
  alarms: readonly RankedAlarm[],
  nowMs: number,
): AlarmLightColour | undefined {
  const decisive = decisiveOf(alarms.filter(drivesLight));
  return decisive !== undefined && flashIsOn(decisive.priority, decisive.startedAtMs, nowMs)
    ? LIGHT_COLOURS[decisive.priority]
    : undefined;
}

/**
 * What the sound engine reads (B8-ALM-110 to B8-ALM-118): the highest audible priority, whether a
 * pause silences everything, and the counters of the low-priority onsets and of the reminders. A
 * function of the alarm state and the audio-off group only, so the tones follow the state and not
 * the screen tick.
 *
 * @param alarms - The alarms.
 * @param settings - The settings in force.
 * @returns The tone signals.
 */
export function alarmToneSignalsOf(
  alarms: AlarmsState,
  settings: MonitorB8SetupProfile,
): AlarmToneSignals {
  const { audio } = alarms;
  const highest = highestAudible(alarms.set, {
    pause: audio.pause,
    critical: audio.critical,
    group: settings.alarms.audioOffGroup,
  });
  return {
    highestAudible: highest,
    audioPaused: isRunning(audio.pause) && highest === undefined,
    lowOnsets: audio.lowOnsets,
    reminderTriggers: audio.reminderTriggers,
  };
}

/**
 * The signals of the alarm system at a time (05): the tone signals, the lights, the key colour and
 * the alarm area, all derived from the alarm state and the audio-off group in force.
 *
 * @param alarms - The alarms.
 * @param settings - The settings in force.
 * @param nowMs - The time of the clock, for the flash phase of the light.
 * @returns The signals.
 */
export function alarmSignalsOf(
  alarms: AlarmsState,
  settings: MonitorB8SetupProfile,
  nowMs: number,
): AlarmSignals {
  const { audio } = alarms;
  const ranked = rankedAlarmsOf(alarms);
  return {
    ...alarmToneSignalsOf(alarms, settings),
    rightLight: rightLightOf(ranked, nowMs),
    leftLight: isRunning(audio.pause) || settings.alarms.audioOffGroup !== "none",
    audioPauseKeyYellow: ranked.length > 0,
    areaEntries: areaEntriesOf(ranked),
  };
}

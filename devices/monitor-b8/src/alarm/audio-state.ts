import type { AlarmSetState } from "@openresus/device-sdk/alarms";

import { fixedPriorityOf, isAlarmId } from "./alarm-catalogue.js";
import { audibleAlarms } from "./audibility.js";
import { inAudioOffGroup } from "./audio-off-groups.js";
import { noPause } from "./audio-pause.js";

import type { AlarmId } from "./alarm-catalogue.js";
import type { AudibilityRule } from "./audibility.js";
import type { AudioOffGroup } from "./audio-off-groups.js";
import type { DevicePause } from "./audio-pause.js";

/** The reminder of an audio-off group comes this long after the first alarm of the group and then this often (B8-ALM-117). */
export const REMINDER_PERIOD_MS = 120_000;

/** What the alarm system remembers about the sound: the pause, the critical alarms and the counters of the tone request (05, "Audible signals"). */
export interface AudioState {
  readonly pause: DevicePause;
  /** The alarms whose critical limit is reached in the last evaluation (breakthrough, OQ-1467). */
  readonly critical: readonly AlarmId[];
  /** The low-priority alarms that were audible in the last evaluation, to find the new ones (B8-ALM-113, OQ-1474). */
  readonly lowAudible: readonly AlarmId[];
  /** How many low-priority alarms became audible so far (B8-SND-006). */
  readonly lowOnsets: number;
  /** The time of the next reminder; `undefined` without an alarm of the selected group (B8-ALM-117). */
  readonly reminderDueMs: number | undefined;
  /** How many reminders came due so far (B8-SND-009). */
  readonly reminderTriggers: number;
  /** The NIBP result whose limit alarms a pause press ended (B8-ALM-124, OQ-1470). */
  readonly nibpEndedAtMs: number | undefined;
}

/** The sound state of a device that has just been switched on (B8-ALM-201). */
export const FRESH_AUDIO: AudioState = {
  pause: noPause(),
  critical: [],
  lowAudible: [],
  lowOnsets: 0,
  reminderDueMs: undefined,
  reminderTriggers: 0,
  nibpEndedAtMs: undefined,
};

/** The alarms and their sound state; the part of `AlarmsState` that the pause functions change. */
export interface AudioSlice {
  readonly set: AlarmSetState;
  readonly audio: AudioState;
}

/** The reminder after an evaluation: planned 120 s after the first alarm of the group, then every 120 s (B8-ALM-117, OQ-1473). */
function reminderAfter(
  audio: AudioState,
  groupAlarmActive: boolean,
  nowMs: number,
): Pick<AudioState, "reminderDueMs" | "reminderTriggers"> {
  const { reminderDueMs: due, reminderTriggers: triggers } = audio;
  if (!groupAlarmActive) {
    return { reminderDueMs: undefined, reminderTriggers: triggers };
  }
  if (due === undefined) {
    return { reminderDueMs: nowMs + REMINDER_PERIOD_MS, reminderTriggers: triggers };
  }
  if (nowMs < due) {
    return { reminderDueMs: due, reminderTriggers: triggers };
  }
  const periods = Math.floor((nowMs - due) / REMINDER_PERIOD_MS) + 1;
  return { reminderDueMs: due + periods * REMINDER_PERIOD_MS, reminderTriggers: triggers + 1 };
}

/** An alarm of the selected group is active or latched. */
function groupAlarmActive(set: AlarmSetState, group: AudioOffGroup): boolean {
  return set.instances.some(
    (instance) =>
      isAlarmId(instance.id) &&
      (instance.status === "active" || instance.status === "latched") &&
      inAudioOffGroup(group, instance.id),
  );
}

/**
 * The sound state after an evaluation: the critical alarms, the low-priority alarms that became
 * audible (B8-ALM-113) and the reminder (B8-ALM-117).
 *
 * @param audio - The sound state before.
 * @param set - The alarms after the evaluation.
 * @param critical - The alarms whose critical limit is reached.
 * @param group - The audio-off group in force.
 * @param nowMs - The time of the clock.
 * @returns The new sound state.
 */
export function updateAudio(
  audio: AudioState,
  set: AlarmSetState,
  critical: readonly AlarmId[],
  group: AudioOffGroup,
  nowMs: number,
): AudioState {
  const rule: AudibilityRule = { pause: audio.pause, critical, group };
  const lowAudible = audibleAlarms(set, rule)
    .filter((instance) => fixedPriorityOf(instance.priority) === "low")
    .flatMap((instance) => (isAlarmId(instance.id) ? [instance.id] : []));
  const onsets = lowAudible.filter((id) => !audio.lowAudible.includes(id)).length;
  return {
    ...audio,
    critical,
    lowAudible,
    lowOnsets: audio.lowOnsets + onsets,
    ...reminderAfter(audio, group !== "none" && groupAlarmActive(set, group), nowMs),
  };
}

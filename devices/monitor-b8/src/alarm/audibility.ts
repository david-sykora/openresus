import { selectAlarmTone } from "@openresus/device-sdk/alarms";
import type { AlarmInstance, AlarmSetState } from "@openresus/device-sdk/alarms";

import { fixedPriorityOf, isAlarmId } from "./alarm-catalogue.js";
import { inAudioOffGroup } from "./audio-off-groups.js";
import { isRunning } from "./audio-pause.js";
import { isBreakthrough } from "./breakthrough.js";

import type { AlarmId, FixedPriority } from "./alarm-catalogue.js";
import type { AudioOffGroup } from "./audio-off-groups.js";
import type { DevicePause } from "./audio-pause.js";

/** What decides whether an alarm sounds besides its own state. */
export interface AudibilityRule {
  readonly pause: DevicePause;
  /** The alarms whose critical limit is reached (breakthrough, OQ-1467). */
  readonly critical: readonly AlarmId[];
  /** The audio-off group in force (B8-ALM-150). */
  readonly group: AudioOffGroup;
}

/**
 * Whether an alarm instance is audible (B8-ALM-110, B8-ALM-130, B8-ALM-152): it is active or
 * latched, not acknowledged and not in the selected audio-off group; while a pause runs only a
 * breakthrough alarm that the pause lets through sounds (B8-ALM-141, B8-ALM-143). An alarm that
 * started during a pause and still holds when the pause ends sounds from then on (OQ-1474).
 *
 * @param instance - The instance.
 * @param rule - The pause, the critical alarms and the group.
 * @returns `true` when the alarm makes a sound.
 */
export function isAudible(instance: AlarmInstance, rule: AudibilityRule): boolean {
  if (!isAlarmId(instance.id)) {
    return false;
  }
  if (instance.status !== "active" && instance.status !== "latched") {
    return false;
  }
  if (inAudioOffGroup(rule.group, instance.id)) {
    return false;
  }
  return (
    !isRunning(rule.pause) ||
    (rule.pause.allowsBreakthrough && isBreakthrough(instance.id, instance.priority, rule.critical))
  );
}

/**
 * The audible alarms.
 *
 * @param set - The alarms.
 * @param rule - The pause, the critical alarms and the group.
 * @returns The audible instances.
 */
export function audibleAlarms(set: AlarmSetState, rule: AudibilityRule): readonly AlarmInstance[] {
  return set.instances.filter((instance) => isAudible(instance, rule));
}

/**
 * The priority of the alarm tone (B8-ALM-110, B8-SND-004): the highest among the audible alarms.
 *
 * @param set - The alarms.
 * @param rule - The pause, the critical alarms and the group.
 * @returns The priority, or `undefined` when no alarm is audible.
 */
export function highestAudible(
  set: AlarmSetState,
  rule: AudibilityRule,
): FixedPriority | undefined {
  const priority = selectAlarmTone(set.instances, (instance) => isAudible(instance, rule));
  return priority === undefined ? undefined : fixedPriorityOf(priority);
}

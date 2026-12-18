import { highestPriority } from "./alarm-ranking.js";

import type { AlarmPriority } from "./alarm-priority.js";
import type { PrioritisedAlarm } from "./alarm-ranking.js";

/** What the sound engine does when the priority of the alarm tone changes. */
export type AlarmToneChange = "keep" | "switch";

/**
 * The priority of the alarm tone: the highest priority among the alarms that the device
 * calls audible.
 *
 * @param entries - The alarms.
 * @param isAudible - The device's predicate (not acknowledged, not in an audio-off group, ...).
 * @returns The priority, or `undefined` when no alarm is audible.
 */
export function selectAlarmTone<TEntry extends PrioritisedAlarm>(
  entries: readonly TEntry[],
  isAudible: (entry: TEntry) => boolean,
): AlarmPriority | undefined {
  return highestPriority(entries, isAudible);
}

/**
 * What a change of the tone priority means: `keep` the running pattern while the priority is
 * unchanged, `switch` (stop the old pattern, start the new one from its beginning) otherwise,
 * also to and from `undefined`.
 *
 * @param previous - The tone priority before.
 * @param next - The tone priority now.
 * @returns `keep` or `switch`.
 */
export function alarmToneChange(
  previous: AlarmPriority | undefined,
  next: AlarmPriority | undefined,
): AlarmToneChange {
  return previous === next ? "keep" : "switch";
}

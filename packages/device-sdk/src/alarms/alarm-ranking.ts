import { ALARM_PRIORITIES, priorityUrgency } from "./alarm-priority.js";

import type { AlarmPriority } from "./alarm-priority.js";

/** What the choice of a priority needs to know about an alarm. */
export interface PrioritisedAlarm {
  readonly priority: AlarmPriority;
}

/** What the ranking needs to know about an alarm. */
export interface RankableAlarm extends PrioritisedAlarm {
  readonly id: string;
  /** The clock time at which the alarm became active; the newest comes first within equals. */
  readonly activeSinceMs: number;
  /** The kind of the alarm (for example physiological or technical), ordered by the `kindOrder` of the device. */
  readonly kind?: string | undefined;
}

function kindRank(kind: string | undefined, kindOrder: readonly string[]): number {
  const index = kind === undefined ? -1 : kindOrder.indexOf(kind);
  return index < 0 ? kindOrder.length : index;
}

/** The first difference that is not 0, or 0: the comparison of the next criterion decides only between equals. */
function firstDifference(differences: readonly number[]): number {
  return differences.find((difference) => difference !== 0) ?? 0;
}

/**
 * Orders alarms for display: by priority (`high`, `medium`, `low`, `informational`), then
 * by the kind order the device passes (the first kind first; a kind that is not listed last), then
 * the newest `activeSinceMs` first, then by id for a stable order. Without a kind order the kind is
 * ignored.
 *
 * @param entries - The alarms.
 * @param kindOrder - The kinds in the order they are shown, or none.
 * @returns A new array in the order of the display.
 */
export function rankAlarms<TEntry extends RankableAlarm>(
  entries: readonly TEntry[],
  kindOrder: readonly string[] = [],
): readonly TEntry[] {
  return entries.toSorted((left, right) =>
    firstDifference([
      priorityUrgency(right.priority) - priorityUrgency(left.priority),
      kindRank(left.kind, kindOrder) - kindRank(right.kind, kindOrder),
      right.activeSinceMs - left.activeSinceMs,
      left.id === right.id ? 0 : left.id < right.id ? -1 : 1,
    ]),
  );
}

/**
 * The highest priority among the entries that a predicate accepts.
 *
 * @param entries - The alarms.
 * @param predicate - Which alarms count; all when omitted.
 * @returns The highest priority, or `undefined` when no entry counts.
 */
export function highestPriority<TEntry extends PrioritisedAlarm>(
  entries: readonly TEntry[],
  predicate: (entry: TEntry) => boolean = () => true,
): AlarmPriority | undefined {
  return ALARM_PRIORITIES.find((priority) =>
    entries.some((entry) => entry.priority === priority && predicate(entry)),
  );
}

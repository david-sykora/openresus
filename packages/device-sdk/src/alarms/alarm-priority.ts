/** The priority of an alarm, from the most to the least urgent; `informational` never sounds or latches. */
export type AlarmPriority = "high" | "medium" | "low" | "informational";

/** The priorities from the most to the least urgent. */
export const ALARM_PRIORITIES: readonly AlarmPriority[] = [
  "high",
  "medium",
  "low",
  "informational",
];

/**
 * The urgency of a priority as a number, so that priorities can be compared.
 *
 * @param priority - The priority.
 * @returns 3 for `high`, 2 for `medium`, 1 for `low` and 0 for `informational`.
 */
export function priorityUrgency(priority: AlarmPriority): number {
  switch (priority) {
    case "high":
      return 3;
    case "medium":
      return 2;
    case "low":
      return 1;
    case "informational":
      return 0;
  }
}

/**
 * Whether the first priority is more urgent than the second.
 *
 * @param first - The priority that is tested.
 * @param second - The priority it is compared with.
 * @returns `true` when `first` is strictly more urgent.
 */
export function isMoreUrgent(first: AlarmPriority, second: AlarmPriority): boolean {
  return priorityUrgency(first) > priorityUrgency(second);
}

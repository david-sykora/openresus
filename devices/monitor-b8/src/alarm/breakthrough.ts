import type { AlarmPriority } from "@openresus/device-sdk/alarms";

import type { AlarmId } from "./alarm-catalogue.js";

/** The derived arrhythmia alarms that are always high and always break through (B8-ALM-140). */
const ALWAYS_BREAKTHROUGH: readonly AlarmId[] = ["asystole", "vfibVtach"];

/**
 * Whether an alarm at a priority is a breakthrough alarm (B8-ALM-140): `Asystole` and `V Fib/V
 * Tach`, `V Tach` while it is high (set or forced, B8-ALM-148) and the `Tachy`, `Brady`, `SpO2
 * high` and `SpO2 low` alarms while their critical limit is reached (OQ-1467).
 *
 * @param id - The alarm.
 * @param priority - The priority of its instance.
 * @param critical - The alarms whose critical limit is reached.
 * @returns `true` for a breakthrough alarm.
 */
export function isBreakthrough(
  id: AlarmId,
  priority: AlarmPriority,
  critical: readonly AlarmId[],
): boolean {
  return (
    priority === "high" &&
    (ALWAYS_BREAKTHROUGH.includes(id) || id === "vtach" || critical.includes(id))
  );
}

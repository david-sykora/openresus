import { rankAlarms } from "@openresus/device-sdk/alarms";
import type { AlarmStatus } from "@openresus/device-sdk/alarms";

import { ALARM_KIND_ORDER, fixedPriorityOf, isAlarmId, specOfAlarm } from "./alarm-catalogue.js";

import type { AlarmAreaEntry } from "../messages/message-model.js";
import type { AlarmId, AlarmKind, BoxTarget, FixedPriority } from "./alarm-catalogue.js";
import type { AlarmsState } from "./alarm-model.js";

/** An alarm of the ranked list: what the alarm area, the windows and the sounds show (B8-ALM-009). */
export interface RankedAlarm {
  readonly id: AlarmId;
  readonly priority: FixedPriority;
  readonly kind: AlarmKind;
  /** The numeric that gets the alarm box; `undefined` for a technical alarm (B8-ALM-093). */
  readonly box: BoxTarget | undefined;
  /** Where the alarm is: never `pending`, which is not an alarm yet (B8-ALM-086). */
  readonly status: Exclude<AlarmStatus, "pending">;
  /** The clock time at which the alarm became active; the newest comes first within equals (B8-ALM-081). */
  readonly activeSinceMs: number;
}

/**
 * The alarms in the order of the alarm area (B8-ALM-081): high, medium, low; within a priority
 * physiological before technical, then the newest first, then by the internal alarm id for alarms
 * that became active in the same frame (OQ-1466). A `pending` alarm is not listed.
 *
 * @param state - The alarms.
 * @returns The ranked alarms with their priority, kind, box target and state.
 */
export function rankedAlarmsOf(state: AlarmsState): readonly RankedAlarm[] {
  const entries = state.set.instances.flatMap((instance): readonly RankedAlarm[] => {
    if (!isAlarmId(instance.id) || instance.status === "pending") {
      return [];
    }
    const spec = specOfAlarm(instance.id);
    return [
      {
        id: spec.id,
        priority: fixedPriorityOf(instance.priority),
        kind: spec.kind,
        box: spec.box,
        status: instance.status,
        activeSinceMs: instance.activeSinceMs ?? instance.conditionSinceMs,
      },
    ];
  });
  return rankAlarms(entries, ALARM_KIND_ORDER);
}

/**
 * The entries of the alarm area for the alarms that are shown: active and latched ones in rank
 * order (B8-ALM-085); acknowledged and deactivated ones are not shown.
 *
 * @param alarms - The ranked alarms.
 * @returns The entries for `selectAlarmArea`.
 */
export function areaEntriesOf(alarms: readonly RankedAlarm[]): readonly AlarmAreaEntry[] {
  return alarms
    .filter((alarm) => alarm.status === "active" || alarm.status === "latched")
    .map((alarm) => ({ key: alarm.id, priority: alarm.priority }));
}

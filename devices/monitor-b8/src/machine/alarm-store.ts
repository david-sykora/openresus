import { alarmsDeadline } from "../alarm/alarm-model.js";

import type { AlarmsState } from "../alarm/alarm-model.js";
import type { MonitorQueue } from "./monitor-queue.js";

/** The id of the delayed `alarm.wake` event: one at a time, replaced after every evaluation (05, "Timings", OQ-1465). */
export const ALARM_WAKE_ID = "alarm.wake";

/**
 * Stores new alarms and sets the next wake-up: the one delayed event that makes the machine
 * evaluate the alarms when an arming criterion is met or an onset delay runs out.
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param alarms - The new alarms.
 * @param nowMs - The time of the clock.
 */
export function storeAlarms(queue: MonitorQueue, alarms: AlarmsState, nowMs: number): void {
  queue.assign({ alarms });
  queue.cancel(ALARM_WAKE_ID);
  const due = alarmsDeadline(alarms, nowMs);
  if (due !== undefined) {
    queue.raise({ type: "alarm.wake" }, { id: ALARM_WAKE_ID, delay: Math.max(0, due - nowMs) });
  }
}

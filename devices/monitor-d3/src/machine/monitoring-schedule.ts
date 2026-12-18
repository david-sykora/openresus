import { monitoringDeadline } from "../monitoring/monitoring-state.js";

import type { MonitoringState } from "../monitoring/monitoring-state.js";
import type { MachineContext } from "./context.js";
import type { MonitorD3Event } from "./events.js";

/** The id of the delayed `monitor.wake` event: one at a time, replaced after every change (04, "Timings"). */
export const MONITOR_WAKE_ID = "monitor.wake";

/** The id and the delay of a delayed event. */
export interface DelayOptions {
  readonly id: string;
  readonly delay: number;
}

/** The part of the XState `enqueue` object that the monitoring actions need. */
export interface MonitorQueue {
  readonly assign: (changes: Partial<MachineContext>) => void;
  readonly cancel: (id: string) => void;
  readonly raise: (event: MonitorD3Event, options?: DelayOptions) => void;
}

/**
 * Stores new channels and sets the next wake-up: the one delayed event that makes the machine look
 * at the channels when the next of their edges is due (`timer.relearn`, `timer.hrHold`,
 * `timer.noQrs`, the heart and the HR second).
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param monitoring - The new channels.
 * @param nowMs - The time of the clock.
 * @param more - Further context fields to replace.
 */
export function storeMonitoring(
  queue: MonitorQueue,
  monitoring: MonitoringState,
  nowMs: number,
  more: Partial<MachineContext> = {},
): void {
  queue.assign({ ...more, monitoring });
  queue.cancel(MONITOR_WAKE_ID);
  const due = monitoringDeadline(monitoring, nowMs);
  if (due !== undefined) {
    queue.raise({ type: "monitor.wake" }, { id: MONITOR_WAKE_ID, delay: Math.max(0, due - nowMs) });
  }
}

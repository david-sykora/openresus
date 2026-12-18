import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { monitoringDeadline, observe } from "../monitoring/monitoring-state.js";
import { settingsChanged } from "../nibp/nibp-commands.js";
import { nibpInputOf } from "../nibp/nibp-input.js";
import { localOffsetOf, nibpStepOf, scheduleNibp } from "./nibp-store.js";

import type { MonitoringState } from "../monitoring/monitoring-state.js";
import type { MachineContext } from "./context.js";
import type { MonitorQueue } from "./monitor-queue.js";

/** The id of the delayed `monitor.wake` event: one at a time, replaced after every change (04, "Timings"). */
export const MONITOR_WAKE_ID = "monitor.wake";

/**
 * Stores new channels and sets the next wake-up: the one delayed event that makes the machine look
 * at the channels when the next of their edges is due (B8-ECG-022, B8-ECG-023, B8-CO2-001, ...).
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param monitoring - The new channels.
 * @param settings - The settings in force.
 * @param nowMs - The time of the clock.
 * @param more - Further context fields to replace.
 */
export function storeMonitoring(
  queue: MonitorQueue,
  monitoring: MonitoringState,
  settings: MonitorB8SetupProfile,
  nowMs: number,
  more: Partial<MachineContext> = {},
): void {
  queue.assign({ ...more, monitoring });
  queue.cancel(MONITOR_WAKE_ID);
  const due = monitoringDeadline(monitoring, settings, nowMs);
  if (due !== undefined) {
    queue.raise({ type: "monitor.wake" }, { id: MONITOR_WAKE_ID, delay: Math.max(0, due - nowMs) });
  }
}

/**
 * Applies new settings: the channels look at the patient again with them (the lead of ECG 1, the
 * averaging, the apnea limit), the NIBP takes its cycle time and initial pressure (B8-NBP-043,
 * B8-NBP-022) and the wake-ups are set anew (B8-ECG-006, B8-PWR-050).
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before.
 * @param settings - The new settings in force.
 */
export function applySettings(
  queue: MonitorQueue,
  context: MachineContext,
  settings: MonitorB8SetupProfile,
): void {
  const nowMs = context.clock.now();
  const nibp = settingsChanged(
    nibpStepOf(context),
    nibpInputOf(settings, context.patient, localOffsetOf(context)),
    context.settings.nibp,
    nowMs,
  );
  storeMonitoring(
    queue,
    observe(context.monitoring, context.patient, settings, nowMs),
    settings,
    nowMs,
    { settings, nibp: nibp.state, nextNibpFailure: nibp.armed },
  );
  scheduleNibp(queue, nibp, nowMs);
}

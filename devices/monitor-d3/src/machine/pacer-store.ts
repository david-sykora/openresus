import { pacerDeadline } from "../pacer/pacer-pulses.js";
import { sessionTimeAt } from "./session-time.js";

import type { PacerEffect, PacerStep } from "../pacer/pacer-step.js";
import type { AlarmTriggerCall } from "./actions/alarm-state-actions.js";
import type { MachineContext } from "./context.js";
import type { MonitorQueue } from "./monitoring-schedule.js";

/** The id of the delayed `pacer.wake` event: one at a time, replaced after every change. */
export const PACER_WAKE_ID = "pacer.wake";

/** The queue of an `enqueueActions` action with the function call that runs a side effect in order. */
export interface PacerQueue extends MonitorQueue {
  (action: (() => void) | AlarmTriggerCall): void;
}

/**
 * Sends `pacingChanged` for a report (D3-PAC-053, D3-PAC-054): never `overdrive`, `pauseKind` only
 * while paused.
 *
 * @param context - The context of the machine.
 * @param effect - The report with its time.
 */
export function sendPacerReport(context: MachineContext, effect: PacerEffect): void {
  const { report } = effect;
  context.sendAction({
    type: "pacingChanged",
    on: report.on,
    rateBpm: report.rateBpm,
    currentMa: report.currentMa,
    mode: report.mode,
    paused: report.paused,
    ...(report.pauseKind === undefined ? {} : { pauseKind: report.pauseKind }),
    at: sessionTimeAt(effect.atMs),
  });
}

/**
 * Stores a step of the pacer, sets its wake-up (one delayed `pacer.wake` for the next pulse,
 * replaced after every change) and queues the reports of the step in order.
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before the step.
 * @param step - The step.
 * @param nowMs - The clock time.
 */
export function storePacer(
  queue: PacerQueue,
  context: MachineContext,
  step: PacerStep,
  nowMs: number,
): void {
  queue.assign({ pacer: step.state });
  queue.cancel(PACER_WAKE_ID);
  const due = pacerDeadline(step.state, nowMs);
  if (due !== undefined) {
    queue.raise({ type: "pacer.wake" }, { id: PACER_WAKE_ID, delay: Math.ceil(due - nowMs) });
  }
  for (const effect of step.effects) {
    queue(() => {
      sendPacerReport(context, effect);
    });
  }
}

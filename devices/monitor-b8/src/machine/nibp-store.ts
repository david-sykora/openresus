import { nibpDeadline } from "../nibp/nibp-step.js";
import { nibpDoneTone } from "../sound/nibp-tone.js";
import { sessionTimeAt } from "./session-time.js";

import type { NibpEffect, NibpStep } from "../nibp/nibp-effects.js";
import type { MachineContext } from "./context.js";
import type { MachineEffect } from "./effects.js";
import type { MonitorQueue } from "./monitor-queue.js";

/** The id of the delayed `nibp.wake` event: one at a time, replaced after every change (04, "NIBP transitions"). */
export const NIBP_WAKE_ID = "nibp.wake";

/**
 * The NIBP state of the machine as the start of a step: the state, the armed failure and no
 * effects.
 *
 * @param context - The context of the machine.
 * @returns The step.
 */
export function nibpStepOf(context: Pick<MachineContext, "nibp" | "nextNibpFailure">): NibpStep {
  return { state: context.nibp, armed: context.nextNibpFailure, effects: [] };
}

/**
 * The local time of day minus the session clock, in whole milliseconds: the cycle grid of NIBP Auto
 * follows the local time (B8-NBP-041).
 *
 * @param context - The context of the machine.
 * @returns The offset.
 */
export function localOffsetOf(context: Pick<MachineContext, "clock" | "localTime">): number {
  const nowMs = context.clock.now();
  return Math.round(context.localTime(nowMs) - nowMs);
}

/** The machine effect of a NIBP effect: the device action or the completed tone (B8-NBP-028, B8-NBP-029, B8-NBP-061). */
function effectOf(effect: NibpEffect): MachineEffect | undefined {
  switch (effect.kind) {
    case "measured":
      return {
        type: "sendAction",
        action: {
          type: "nibpMeasured",
          systolic: effect.systolic,
          diastolic: effect.diastolic,
          mean: effect.mean,
          at: sessionTimeAt(effect.atMs),
        },
      };
    case "failed":
      return {
        type: "sendAction",
        action: { type: "nibpFailed", kind: effect.failure, at: sessionTimeAt(effect.atMs) },
      };
    case "done":
      return nibpDoneTone(effect.volume);
  }
}

/**
 * Sets the next wake-up of the NIBP and emits the effects of a step: one delayed `nibp.wake` for the
 * next event in time, replaced after every change.
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param step - The step.
 * @param nowMs - The time of the clock.
 */
export function scheduleNibp(queue: MonitorQueue, step: NibpStep, nowMs: number): void {
  queue.cancel(NIBP_WAKE_ID);
  const due = nibpDeadline(step.state);
  if (due !== undefined) {
    queue.raise({ type: "nibp.wake" }, { id: NIBP_WAKE_ID, delay: Math.max(0, due - nowMs) });
  }
  for (const effect of step.effects) {
    const machineEffect = effectOf(effect);
    if (machineEffect !== undefined) {
      queue.emit(machineEffect);
    }
  }
}

/**
 * Stores a step of the NIBP and schedules what follows.
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param step - The step.
 * @param nowMs - The time of the clock.
 */
export function storeNibp(queue: MonitorQueue, step: NibpStep, nowMs: number): void {
  queue.assign({ nibp: step.state, nextNibpFailure: step.armed });
  scheduleNibp(queue, step, nowMs);
}

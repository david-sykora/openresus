import type { PatientSnapshot } from "@openresus/protocol";

import { nibpInputOf } from "../nibp/nibp-input.js";
import { nibpDeadline } from "../nibp/nibp-step.js";
import { sessionTimeAt } from "./session-time.js";

import type { NibpEffect, NibpStep } from "../nibp/nibp-effects.js";
import type { NibpInput } from "../nibp/nibp-model.js";
import type { MachineContext } from "./context.js";
import type { MonitorQueue } from "./monitoring-schedule.js";
import type { TraineeSettings } from "./trainee-settings.js";

/** The id of the delayed `nibp.wake` event: one at a time, replaced after every change (04, "NIBP (NB)"). */
export const NIBP_WAKE_ID = "nibp.wake";

/** The id of the tone the result plays (D3-NBP-028, D3-SND-016). */
export const NIBP_DONE_TONE_ID = "tone-nibp-done";

/** The queue of an `enqueueActions` action with the function call that runs a side effect in order. */
export interface NibpQueue extends MonitorQueue {
  (action: () => void): void;
}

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
 * What a step reads: the NIBP settings and the category of the trainee settings, and the patient.
 *
 * @param settings - The trainee settings in force.
 * @param patient - The latest patient snapshot.
 * @returns The input.
 */
export function nibpInputOfSettings(
  settings: TraineeSettings,
  patient: PatientSnapshot | undefined,
): NibpInput {
  return nibpInputOf(settings.nibp, settings.category, patient);
}

/**
 * The input of a step at the time of a context.
 *
 * @param context - The context of the machine.
 * @returns The input.
 */
export function nibpInputOfContext(context: MachineContext): NibpInput {
  return nibpInputOfSettings(context.traineeSettings, context.patient);
}

/** Runs the side effect of a NIBP effect: the device action or the completed tone (D3-NBP-027, D3-NBP-028, D3-NBP-041). */
function runEffect(context: MachineContext, effect: NibpEffect): void {
  switch (effect.kind) {
    case "measured":
      context.sendAction({
        type: "nibpMeasured",
        systolic: effect.systolic,
        diastolic: effect.diastolic,
        mean: effect.mean,
        at: sessionTimeAt(effect.atMs),
      });
      return;
    case "failed":
      context.sendAction({
        type: "nibpFailed",
        kind: effect.failure,
        at: sessionTimeAt(effect.atMs),
      });
      return;
    case "done":
      context.sound.play(NIBP_DONE_TONE_ID, context.traineeSettings.keyVolume);
      return;
  }
}

/**
 * Stores a step of the NIBP, sets the next wake-up (one delayed `nibp.wake` for the next event in
 * time, replaced after every change) and queues the effects of the step in order.
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before the step.
 * @param step - The step.
 * @param nowMs - The time of the clock.
 */
export function storeNibp(
  queue: NibpQueue,
  context: MachineContext,
  step: NibpStep,
  nowMs: number,
): void {
  queue.assign({ nibp: step.state, nextNibpFailure: step.armed });
  queue.cancel(NIBP_WAKE_ID);
  const due = nibpDeadline(step.state);
  if (due !== undefined) {
    queue.raise({ type: "nibp.wake" }, { id: NIBP_WAKE_ID, delay: Math.max(0, due - nowMs) });
  }
  for (const effect of step.effects) {
    queue(() => {
      runEffect(context, effect);
    });
  }
}

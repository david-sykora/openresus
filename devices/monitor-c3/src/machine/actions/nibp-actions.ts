import { assertEvent } from "xstate";

import { stepNibp } from "../../nibp/nibp-step.js";
import { base } from "../base-setup.js";
import { nibpEventOf, nibpInputOf } from "../nibp-events.js";
import { sessionTimeOf } from "../session-time.js";
import { startTimer, stopTimer } from "../timers.js";

import type {
  NibpFailedEffect,
  NibpLogEffect,
  NibpMeasuredEffect,
  NibpTextEffect,
  NibpTimerEffect,
} from "../../nibp/nibp-effects.js";
import type { MachineContext } from "../context.js";
import type { MachineEffect } from "../effects.js";
import type { MachineEvent } from "../machine-event.js";
import type { MachineAction } from "../timers.js";

/** The action that starts or stops the timer an effect names. */
function timerActionOf(effect: NibpTimerEffect): MachineAction {
  return effect.delayMs === undefined
    ? stopTimer(effect.name)
    : startTimer(effect.name, effect.delayMs);
}

/** The event of the region `messages` that adds or removes the text of an effect. */
function textEventOf(effect: NibpTextEffect): MachineEvent {
  return effect.add
    ? { type: "msg.add", key: effect.key }
    : { type: "msg.remove", key: effect.key };
}

/**
 * The effect for the host that a device action or a log line of a step stands for (NB08, NB09,
 * NB10): `nibpMeasured`, `nibpFailed` and the line `NIBP result: ...`.
 */
function emittedOf(
  effect: NibpMeasuredEffect | NibpFailedEffect | NibpLogEffect,
  context: MachineContext,
): MachineEffect {
  const at = sessionTimeOf(context.clock);
  switch (effect.kind) {
    case "measured":
      return {
        type: "sendAction",
        action: {
          type: "nibpMeasured",
          systolic: effect.systolic,
          diastolic: effect.diastolic,
          mean: effect.mean,
          at,
        },
      };
    case "failed":
      return { type: "sendAction", action: { type: "nibpFailed", kind: effect.failure, at } };
    case "log":
      return { type: "logEvent", text: effect.text, atMs: context.clock.now() };
  }
}

/** The actions of the region `nibp` (NB01 to NB32) and of the armed failure of the root context. */
export const nibpActions = {
  /** Runs the pure step of the region for the event and applies its state and effects. */
  nibpStep: base.enqueueActions(({ context, event, enqueue }) => {
    const nibpEvent = nibpEventOf(event);
    if (nibpEvent === undefined) {
      return;
    }
    const step = stepNibp(context.nibp, nibpEvent, nibpInputOf(context));
    enqueue.assign({ nibp: step.state, nibpNextFailure: step.armed });
    for (const effect of step.effects) {
      if (effect.kind === "timer") {
        enqueue(timerActionOf(effect));
      } else if (effect.kind === "text") {
        enqueue.raise(textEventOf(effect));
      } else {
        enqueue.emit(emittedOf(effect, context));
      }
    }
  }),

  /** NB28: the instructor arms or clears the failure of the next completed measurement; nothing is shown. */
  storeNibpFailure: base.assign(({ event }) => {
    assertEvent(event, "server.nibpFailNext");
    return { nibpNextFailure: event.kind ?? undefined };
  }),
};

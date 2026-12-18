import { assertEvent } from "xstate";

import { armFailure, failNow, pressAuto, pressStart, pressStat } from "../../nibp/nibp-commands.js";
import { nibpInputOf } from "../../nibp/nibp-input.js";
import { advanceNibp } from "../../nibp/nibp-step.js";
import { base } from "../base-setup.js";
import { localOffsetOf, nibpStepOf, storeNibp } from "../nibp-store.js";

import type { NibpStep } from "../../nibp/nibp-effects.js";
import type { NibpInput } from "../../nibp/nibp-model.js";
import type { MachineContext } from "../context.js";

/** What the machine gives a NIBP command: the step, the settings and the patient, and the time. */
type NibpCommand = (step: NibpStep, input: NibpInput, nowMs: number) => NibpStep;

/** The input of a step at the time of a context (the settings and the patient in force). */
function inputOfContext(context: MachineContext): NibpInput {
  return nibpInputOf(context.settings, context.patient, localOffsetOf(context));
}

/** An action that runs one NIBP command on the context at the time of the clock. */
function nibpAction(command: NibpCommand): ReturnType<typeof base.enqueueActions> {
  return base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    storeNibp(enqueue, command(nibpStepOf(context), inputOfContext(context), nowMs), nowMs);
  });
}

/** The actions of the NIBP measurement (04, "NIBP"): the keys, the wake-up, the instructor and the cuff. */
export const nibpActions = {
  /** B8-NBP-010, B8-NBP-012, B8-NBP-014: `NIBP Start`, `NIBP Cancel`, `Start Manual NIBP`, `Cancel NIBP`. */
  nibpStartKey: nibpAction(pressStart),

  /** B8-NBP-011, B8-NBP-012: `NIBP Auto Start`, `NIBP Auto Stop`, `Start Cycling`, `Stop Cycling`. */
  nibpAutoKey: nibpAction(pressAuto),

  /** B8-NBP-012, B8-NBP-050 to B8-NBP-053: `Start STAT`, `Stop STAT`. */
  nibpStatKey: nibpAction(pressStat),

  /** The next event is due: a step, the result, a start of the schedule (04, "NIBP transitions"). */
  nibpWake: nibpAction(advanceNibp),

  /** B8-NBP-060: the failure of the next measurement is armed or cleared, in every power state. */
  nibpArmFailure: base.assign(({ context, event }) => {
    assertEvent(event, "nibp.armFailure");
    return { nextNibpFailure: armFailure(nibpStepOf(context), event.kind ?? undefined).armed };
  }),

  /** B8-NBP-060: the running measurement fails at once, and the armed failure with it. */
  nibpFailNow: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "nibp.failNow");
    const nowMs = context.clock.now();
    storeNibp(
      enqueue,
      failNow(nibpStepOf(context), inputOfContext(context), event.kind, nowMs),
      nowMs,
    );
  }),
};

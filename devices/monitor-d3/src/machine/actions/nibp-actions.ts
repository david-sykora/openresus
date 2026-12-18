import { assertEvent } from "xstate";

import {
  aedEntered,
  aedLeft,
  armFailure,
  failNow,
  leftMainScreen,
  observeCuff,
  pressKey,
  selectStat,
  settingsChanged,
} from "../../nibp/nibp-commands.js";
import { advanceNibp } from "../../nibp/nibp-step.js";
import { base } from "../base-setup.js";
import {
  NIBP_WAKE_ID,
  nibpInputOfContext,
  nibpInputOfSettings,
  nibpStepOf,
  storeNibp,
} from "../nibp-store.js";

import type { NibpStep } from "../../nibp/nibp-effects.js";
import type { NibpInput } from "../../nibp/nibp-model.js";
import type { MachineContext } from "../context.js";

/** What the machine gives a NIBP command: the step, the settings, the category and the patient, and the time. */
type NibpCommand = (step: NibpStep, input: NibpInput, nowMs: number) => NibpStep;

/** An action that runs one NIBP command on the context at the time of the clock. */
function nibpAction(command: NibpCommand): ReturnType<typeof base.enqueueActions> {
  return base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    storeNibp(
      enqueue,
      context,
      command(nibpStepOf(context), nibpInputOfContext(context), nowMs),
      nowMs,
    );
  });
}

/** The entry or exit of AED mode in the NIBP (NB17, NB18, D3-NBP-052). */
export function nibpModeAction(entering: boolean): ReturnType<typeof base.enqueueActions> {
  return nibpAction(entering ? aedEntered : aedLeft);
}

/** The actions of the NIBP measurement (04, "NIBP"): the key, the wake-up, the menu, the instructor, the cuff and the leaving of the main screen. */
export const nibpActions = {
  /** D3-NBP-010, D3-CTL-032: `nibp` starts a measurement when none runs and stops the running one. */
  nibpKey: nibpAction(pressKey),

  /** D3-NBP-015, D3-NBP-016, NB04: `NIBP STAT` selected; nothing in AED mode (no start there). */
  nibpStat: base.enqueueActions(({ context, enqueue }) => {
    if (context.mode === "aed") {
      return;
    }
    const nowMs = context.clock.now();
    storeNibp(
      enqueue,
      context,
      selectStat(nibpStepOf(context), nibpInputOfContext(context), nowMs),
      nowMs,
    );
  }),

  /** The next event is due: the pump, a step, the result, the empty cuff, a scheduled start, STAT (04, "NIBP (NB)"). */
  nibpWake: nibpAction(advanceNibp),

  /** D3-NBP-040: the failure of the next measurement is armed or cleared, in every power state. */
  nibpArmFailure: base.assign(({ context, event }) => {
    assertEvent(event, "nibp.armFailure");
    return { nextNibpFailure: armFailure(nibpStepOf(context), event.kind ?? undefined).armed };
  }),

  /** D3-NBP-040, NB12: the running measurement fails at once and the armed failure with it. */
  nibpFailNow: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "nibp.failNow");
    const nowMs = context.clock.now();
    storeNibp(
      enqueue,
      context,
      failNow(nibpStepOf(context), nibpInputOfContext(context), event.kind, nowMs),
      nowMs,
    );
  }),

  /** D3-NBP-044, NB14: a snapshot without the cuff ends a running measurement. The input reads the new snapshot. */
  nibpPatientChanged: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.updated");
    const nowMs = context.clock.now();
    const input = nibpInputOfSettings(context.traineeSettings, event.snapshot);
    storeNibp(enqueue, context, observeCuff(nibpStepOf(context), input, nowMs), nowMs);
  }),

  /** D3-PWR-021, OQ-2438: the device leaves the main screen: a measurement stops without result and the wake-up goes. */
  stopNibp: base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    enqueue.cancel(NIBP_WAKE_ID);
    enqueue.assign({ nibp: leftMainScreen(nibpStepOf(context), nowMs).state });
  }),
};

/**
 * What the NIBP does with a change of the trainee settings (D3-NBP-013, D3-NBP-014): the step of the
 * `Interval` change, for the machine's `trainee.settingsChanged` handler.
 *
 * @param context - The context before the change.
 * @param next - The trainee settings after the change.
 * @param nowMs - The time of the clock.
 * @returns The step.
 */
export function nibpStepAfterSettings(
  context: MachineContext,
  next: MachineContext["traineeSettings"],
  nowMs: number,
): NibpStep {
  return settingsChanged(
    nibpStepOf(context),
    nibpInputOfSettings(next, context.patient),
    context.traineeSettings.nibp,
    nowMs,
  );
}

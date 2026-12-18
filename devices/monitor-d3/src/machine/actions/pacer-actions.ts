import { assertEvent } from "xstate";

import { freshPacer } from "../../pacer/pacer-model.js";
import {
  complexSensed,
  confirmMode,
  conditionsChanged,
  pressFourToOne,
  releaseFourToOne,
  setOutput,
  setRate,
  settlePacer,
  startPacing,
  stopPacing,
  unchangedPacer,
} from "../../pacer/pacer-step.js";
import { base } from "../base-setup.js";
import { pacerConditionsOf, pacerInputOf } from "../pacer-selectors.js";
import { PACER_WAKE_ID, sendPacerReport, storePacer } from "../pacer-store.js";

import type { PacerState } from "../../pacer/pacer-model.js";
import type { PacerInput } from "../../pacer/pacer-pulses.js";
import type { PacerStep } from "../../pacer/pacer-step.js";
import type { MachineContext } from "../context.js";
import type { PacerQueue } from "../pacer-store.js";

/** A change of the pacer: a pure step from the settled state and what the pulses read of the world. */
type PacerCommand = (state: PacerState, input: PacerInput) => PacerStep;

/**
 * Runs one command on the pacer at the time of the clock. The pulses that are due at or before this
 * moment are delivered first, each at its due time and under what was in force before the command,
 * so a key, a value, a cable or a QRS at the exact moment of a due pulse sees it delivered (the
 * order of 07 for the therapy).
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before.
 * @param command - The change.
 * @param override - What the command sees besides the context: the snapshot that is about to be stored.
 */
export function runPacerCommand(
  queue: PacerQueue,
  context: MachineContext,
  command: PacerCommand,
  override: Partial<MachineContext> = {},
): void {
  const { pacer } = context;
  if (pacer === undefined) {
    return;
  }
  const nowMs = context.clock.now();
  const settled = settlePacer(pacer, pacerInputOf(context));
  const step = command(settled, pacerInputOf({ ...context, ...override }));
  storePacer(queue, context, step, nowMs);
}

/**
 * The world changed (PA02, PA03, PA08 to PA11, PA20): the pacer looks at the pads cable, the pads
 * and the cable ECG as they will be once `next` is stored. Every route that changes one of them
 * (a snapshot, the cable, the lead key, a setting, a mode entry) goes through `storeChange`, which
 * calls this.
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before the change.
 * @param next - The context as it will be once the change is applied.
 */
export function observePacer(
  queue: PacerQueue,
  context: MachineContext,
  next: MachineContext,
): void {
  const { pacer } = context;
  if (pacer === undefined) {
    return;
  }
  const conditions = pacerConditionsOf(next);
  const same =
    conditions.cable === pacer.conditions.cable &&
    conditions.pads === pacer.conditions.pads &&
    conditions.ecgValid === pacer.conditions.ecgValid;
  if (same) {
    return;
  }
  const nowMs = context.clock.now();
  const settled = settlePacer(pacer, pacerInputOf(context));
  storePacer(queue, context, conditionsChanged(settled, conditions, nowMs), nowMs);
}

/** An action that runs one command on the pacer. */
function pacerAction(command: PacerCommand): ReturnType<typeof base.enqueueActions> {
  return base.enqueueActions(({ context, enqueue }) => {
    runPacerCommand(enqueue, context, command);
  });
}

/** The actions of the pacer (09). */
export const pacerActions = {
  /** PA01, D3-PAC-002: the entry into Pacer mode makes a new pacer from the profile in force. */
  pacerEnter: base.enqueueActions(({ context, enqueue }) => {
    const state = freshPacer(context.profile.pacer, pacerConditionsOf(context));
    storePacer(enqueue, context, unchangedPacer(state), context.clock.now());
  }),

  /** PA19, D3-PAC-007, D3-PAC-055: leaving Pacer mode stops pacing as `Stop Pacing` does, sends `pacingChanged { on: false }` and drops the pacer with its facts. */
  pacerLeave: base.enqueueActions(({ context, enqueue }) => {
    const { pacer } = context;
    if (pacer === undefined) {
      return;
    }
    const nowMs = context.clock.now();
    const settled = settlePacer(pacer, pacerInputOf(context));
    const step = stopPacing(settled, "modeLeft", nowMs);
    for (const effect of step.effects) {
      enqueue(() => {
        sendPacerReport(context, effect);
      });
    }
    enqueue.cancel(PACER_WAKE_ID);
    enqueue.assign({ pacer: undefined });
  }),

  /** The next pulse is due. */
  pacerWake: pacerAction((state) => unchangedPacer(state)),

  /** PA04, PA21, D3-PAC-028: `Start Pacing`. */
  pacerStart: pacerAction((state, input) => startPacing(state, input)),

  /** PA05, D3-PAC-030: `Stop Pacing`. */
  pacerStop: pacerAction((state, input) => stopPacing(state, "user", input.nowMs)),

  /** PA06, D3-PAC-033: `4:1` pressed. */
  pacerFourToOne: pacerAction((state, input) => pressFourToOne(state, input)),

  /** PA07, D3-PAC-033: `4:1` released (`release.soft2`). */
  pacerFourToOneRelease: pacerAction((state, input) => releaseFourToOne(state, input)),

  /** PA14, PA15, D3-PAC-020: a rate edit reached a value. */
  pacerSetRate: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "pacer.setRate");
    runPacerCommand(enqueue, context, (state, input) => setRate(state, event.rate, input));
  }),

  /** PA14, PA15, D3-PAC-020: an output edit reached a value. */
  pacerSetOutput: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "pacer.setOutput");
    runPacerCommand(enqueue, context, (state, input) => setOutput(state, event.output, input));
  }),

  /** PA12, PA13, PA16, PA17, D3-PAC-023: the pacer mode choice was confirmed. */
  pacerSetMode: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "pacer.setMode");
    runPacerCommand(enqueue, context, (state, input) => confirmMode(state, event.mode, input));
  }),

  /** D3-PAC-032, D3-PAC-035, D3-PAC-040: a QRS of the server rhythm, as the detection of 04 reports it. */
  pacerQrs: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.qrs");
    runPacerCommand(enqueue, context, (state) =>
      complexSensed(state, { atMs: event.at, qrsMs: event.qrsMs, paced: event.paced === true }),
    );
  }),
};

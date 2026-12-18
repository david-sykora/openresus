import { assertEvent, enqueueActions } from "xstate";

import type { MonitorD3Mode } from "@openresus/protocol";

import { routeDetent, routeKeyPress, routeKnobPress } from "../../input/input-pipeline.js";
import { base } from "../base-setup.js";
import { KEY_IDS } from "../events.js";
import { inputViewOf } from "../input-view.js";

import type { InputOutcome } from "../../input/input-pipeline.js";
import type { MachineContext } from "../context.js";
import type { KeyId, MonitorD3Event } from "../events.js";
import type { EventObject } from "xstate";

/** The sound the key plays (D3-CTL-025, D3-SND-004). */
export const KEY_TONE_ID = "tone-key";

/** The parameter of the input actions: the mode the handler of the mode state belongs to. */
export interface ModeParams {
  readonly mode: MonitorD3Mode;
}

/** The parameter of the detent action: the mode and the direction. */
export interface DetentParams extends ModeParams {
  readonly delta: -1 | 1;
}

/** The part of the XState `enqueue` object that an input outcome needs. */
interface OutcomeQueue {
  /** Enqueues an action function, which a running actor executes in order. */
  (action: () => void): void;
  readonly assign: (changes: Partial<MachineContext>) => void;
  readonly raise: (event: InputOutcome["raise"][number]) => void;
}

/** The key volume a tone of the input plays at: the one the input sets, else the one in force (D3-SND-004, OQ-2383). */
function toneVolumeOf(context: MachineContext, outcome: InputOutcome): number {
  const change = outcome.raise.find((event) => event.type === "trainee.settingsChanged");
  return change?.type === "trainee.settingsChanged"
    ? change.settings.keyVolume
    : context.traineeSettings.keyVolume;
}

/**
 * Carries out an outcome of the pipeline (D3-CTL-023, D3-CTL-025): `tone-key` once at the key volume
 * in force at the start of the tone (a step of `Key Volume` plays at the value it sets, D3-SND-004,
 * OQ-2383), the context changes, then the raised events in order. The tone is an enqueued action, so resolving a transition without executing it plays
 * nothing. An outcome without an effect does nothing at all.
 *
 * @param context - The context before the input.
 * @param outcome - What the input does.
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 */
function carryOut(context: MachineContext, outcome: InputOutcome, queue: OutcomeQueue): void {
  if (outcome.tone) {
    const { sound } = context;
    const volume = toneVolumeOf(context, outcome);
    queue(() => {
      sound.play(KEY_TONE_ID, volume);
    });
  }
  if (Object.keys(outcome.assign).length > 0) {
    queue.assign(outcome.assign);
  }
  outcome.raise.forEach((event) => {
    queue.raise(event);
  });
}

/** The key a `press.<id>` event is for. */
function keyOf(type: string): KeyId | undefined {
  return KEY_IDS.find((id) => type === `press.${id}`);
}

/**
 * An action that collects further actions and takes the mode of its state as a parameter. XState
 * types the parameter of an action by the generics of `enqueueActions`, which the `setup` helper
 * fixes to none, so the generics are given here.
 */
export const modeAction = enqueueActions<
  MachineContext,
  MonitorD3Event,
  ModeParams,
  MonitorD3Event,
  never,
  never,
  never,
  never,
  EventObject
>;

/** The action that steps the navigation knob by one detent, with the direction as a parameter. */
const detentAction = enqueueActions<
  MachineContext,
  MonitorD3Event,
  DetentParams,
  MonitorD3Event,
  never,
  never,
  never,
  never,
  EventObject
>;

/** The actions of the input pipeline (01-controls, "Keys and soft keys" and "Navigation knob"). */
export const inputActions = {
  /** D3-CTL-021, D3-CTL-022, D3-CTL-023: a key acts at the press; the pipeline decides if and what. */
  routeKey: modeAction(({ context, event, enqueue }, params: ModeParams) => {
    const key = keyOf(event.type);
    if (key !== undefined) {
      carryOut(context, routeKeyPress(inputViewOf(context, params.mode), key), enqueue);
    }
  }),

  /** D3-CTL-050, D3-CTL-053, D3-CTL-056, D3-CTL-057: one detent of the navigation knob. */
  routeDetent: detentAction(({ context, enqueue }, params: DetentParams) => {
    carryOut(context, routeDetent(inputViewOf(context, params.mode), params.delta), enqueue);
  }),

  /** D3-CTL-051, D3-CTL-054: a press of the navigation knob. */
  routeKnobPress: modeAction(({ context, event, enqueue }, params: ModeParams) => {
    assertEvent(event, "navKnob.press");
    carryOut(context, routeKnobPress(inputViewOf(context, params.mode)), enqueue);
  }),

  /** KN10, D3-CTL-066, MN26: a mode change closes the panel, the dialog and the edit; `cursorHome` sets the cursor. */
  closeInput: base.assign({
    focus: undefined,
    edit: undefined,
    panel: undefined,
    dialog: undefined,
  }),

  /** The device was switched on, or the switch-off delay began: no cursor, no panel or dialog, nothing in edit, no mark (D3-PWR-021, D3-PWR-090). */
  resetInput: base.assign({
    focus: undefined,
    edit: undefined,
    panel: undefined,
    dialog: undefined,
    mark: undefined,
  }),
};

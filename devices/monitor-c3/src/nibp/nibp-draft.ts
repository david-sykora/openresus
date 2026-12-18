import type { NibpFailureKind } from "@openresus/protocol";

import { startNibpTimer, stopNibpTimer } from "./nibp-effects.js";

import type { NibpEffect, NibpStep } from "./nibp-effects.js";
import type { NibpState, NibpTextKey } from "./nibp-model.js";

/** A step in progress: the state, the armed failure and the effects so far. */
export type Draft = NibpStep;

/**
 * Starts a draft from the state and the armed failure.
 *
 * @param state - The state before the event.
 * @param armed - The failure the instructor armed, if any.
 * @returns A draft without effects.
 */
export function draftOf(state: NibpState, armed: NibpFailureKind | undefined): Draft {
  return { state, armed, effects: [] };
}

/**
 * Changes fields of the state.
 *
 * @param draft - The draft.
 * @param patch - The fields to replace.
 * @returns The draft with the new state.
 */
export function change(draft: Draft, patch: Partial<NibpState>): Draft {
  return { ...draft, state: { ...draft.state, ...patch } };
}

/**
 * Appends effects.
 *
 * @param draft - The draft.
 * @param effects - The effects, in order.
 * @returns The draft with the effects added.
 */
export function emit(draft: Draft, ...effects: readonly NibpEffect[]): Draft {
  return { ...draft, effects: [...draft.effects, ...effects] };
}

/**
 * Changes the armed failure (a consumed or cleared failure is `undefined`).
 *
 * @param draft - The draft.
 * @param armed - The failure that stays armed.
 * @returns The draft.
 */
export function rearm(draft: Draft, armed: NibpFailureKind | undefined): Draft {
  return { ...draft, armed };
}

/**
 * Removes the NIBP texts from the status/alarm line and stops their 60 s timer (NB04, NB05,
 * NB29).
 *
 * @param draft - The draft.
 * @returns The draft without NIBP texts.
 */
export function clearTexts(draft: Draft): Draft {
  const removed = draft.state.texts.map((key): NibpEffect => ({ kind: "text", add: false, key }));
  return emit(change(draft, { texts: [] }), ...removed, stopNibpTimer("nibpText"));
}

/**
 * Shows NIBP texts on the status/alarm line and restarts their 60 s timer (NB06, NB09, NB11).
 *
 * @param draft - The draft.
 * @param keys - The texts to add.
 * @param textMs - How long they stay at most.
 * @returns The draft with the texts.
 */
export function showTexts(draft: Draft, keys: readonly NibpTextKey[], textMs: number): Draft {
  const added = keys.map((key): NibpEffect => ({ kind: "text", add: true, key }));
  return emit(change(draft, { texts: keys }), ...added, startNibpTimer("nibpText", textMs));
}

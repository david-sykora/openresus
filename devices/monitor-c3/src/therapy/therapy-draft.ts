import type { TherapyEffect, TherapyStep } from "./therapy-effects.js";
import type { TherapyState } from "./therapy-model.js";

/** A step in progress: the state and the effects so far. */
export type Draft = TherapyStep;

/**
 * Starts a draft from the state.
 *
 * @param state - The state before the event.
 * @returns A draft without effects.
 */
export function draftOf(state: TherapyState): Draft {
  return { state, effects: [] };
}

/**
 * Changes fields of the state.
 *
 * @param draft - The draft.
 * @param patch - The fields to replace.
 * @returns The draft with the new state.
 */
export function change(draft: Draft, patch: Partial<TherapyState>): Draft {
  return { ...draft, state: { ...draft.state, ...patch } };
}

/**
 * Appends effects.
 *
 * @param draft - The draft.
 * @param effects - The effects, in order.
 * @returns The draft with the effects added.
 */
export function emit(draft: Draft, ...effects: readonly TherapyEffect[]): Draft {
  return { ...draft, effects: [...draft.effects, ...effects] };
}

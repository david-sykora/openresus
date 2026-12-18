import { change } from "./therapy-draft.js";

import type { AedState } from "./aed-model.js";
import type { Draft } from "./therapy-draft.js";

/**
 * Changes fields of the AED state; nothing happens outside AED mode.
 *
 * @param draft - The draft.
 * @param patch - The fields to replace.
 * @returns The draft with the new AED state.
 */
export function changeAed(draft: Draft, patch: Partial<AedState>): Draft {
  const { aed } = draft.state;
  return aed === undefined ? draft : change(draft, { aed: { ...aed, ...patch } });
}

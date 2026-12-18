import { selectLineItem } from "../../messages/message-model.js";

import type { LineSelection } from "../../messages/message-model.js";
import type { MachineSnapshot } from "../snapshot.js";

/** The message line: the item to draw and the digits of the code entry (C3-MSG-002, C3-MSG-017). */
export interface MessageLine {
  readonly item: LineSelection;
  /** The digits entered in `Enter code: _ _ _ _`; each fills the next `_` (C3-PWR-082). */
  readonly codeDigits: string;
}

/**
 * The message line as a function of the machine state and the injected clock, `undefined` while it
 * has no content (C3-MSG-015, C3-MSG-018).
 *
 * @param snapshot - The state of the machine.
 * @returns The line, or `undefined` when nothing is drawn.
 */
export function messageLineOf(snapshot: MachineSnapshot): MessageLine | undefined {
  const { context } = snapshot;
  const item = selectLineItem(context.messages, context.clock.now());
  return item === undefined ? undefined : { item, codeDigits: context.codeDigits };
}

/**
 * Fills the places of the code prompt with the entered digits: `Enter code: _ _ _ _` becomes
 * `Enter code: 1 _ _ _` after one digit (C3-PWR-082, OQ-559).
 *
 * @param text - The translated text with its four `_` places.
 * @param digits - The digits entered so far.
 * @returns The text with the first places replaced.
 */
export function fillCodePlaces(text: string, digits: string): string {
  let rest = digits;
  return text.replace(/_/gu, (place) => {
    const digit = rest.charAt(0);
    rest = rest.slice(1);
    return digit === "" ? place : digit;
  });
}

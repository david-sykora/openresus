import { softkeySlotOf } from "./keys.js";

import type { MachineContext } from "./context.js";

/**
 * The digit a softkey of the code prompt stands for: `0` to `4` on page 1, `5` to `9` on page 2
 * (C3-PWR-082, C3-PWR-084).
 *
 * @param type - The type of a softkey press event.
 * @param page - The page of digit softkeys.
 * @returns The digit as a character, or `undefined` for softkeys 6 and 7 and other events.
 */
export function digitOfPress(type: string, page: 1 | 2): string | undefined {
  const slot = softkeySlotOf(type);
  if (slot === undefined || slot > 5) {
    return undefined;
  }
  return String(slot - 1 + (page === 2 ? 5 : 0));
}

/** The code the trainee has entered when a digit softkey is pressed, with that digit (PW35, PW36, PW44). */
export function codeWithDigit(context: MachineContext, type: string): string {
  return context.codeDigits + (digitOfPress(type, context.codePage) ?? "");
}

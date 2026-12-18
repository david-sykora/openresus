import { BLANK_SOFT_KEY } from "../input/soft-keys.js";
import { targetViewOf } from "./input-view.js";
import { modeOf } from "./selectors.js";

import type { FocusTarget, FocusTargetId } from "../input/focus-target.js";
import type { SoftKeySlots } from "../input/soft-keys.js";
import type { MachineSnapshot } from "./selectors.js";

/**
 * The three soft-key slots of the machine state (D3-CTL-022). Every slot is blank while the device
 * is not on the main screen.
 *
 * @param snapshot - The state of the machine.
 * @returns The slots, left to right.
 */
export function softKeySlotsOf(snapshot: MachineSnapshot): SoftKeySlots {
  const mode = modeOf(snapshot);
  return mode === undefined || !snapshot.matches("on")
    ? [BLANK_SOFT_KEY, BLANK_SOFT_KEY, BLANK_SOFT_KEY]
    : snapshot.context.softKeys(targetViewOf(snapshot.context, mode));
}

/**
 * The focus targets of the machine state (D3-CTL-053). None while the device is not on the main
 * screen.
 *
 * @param snapshot - The state of the machine.
 * @returns The targets in the order of the knob.
 */
export function focusTargetsOf(snapshot: MachineSnapshot): readonly FocusTarget[] {
  const mode = modeOf(snapshot);
  return mode === undefined || !snapshot.matches("on")
    ? []
    : snapshot.context.targets(targetViewOf(snapshot.context, mode));
}

/**
 * The focused target of the machine state, or `undefined` for none.
 *
 * @param snapshot - The state of the machine.
 * @returns The id of the focused target.
 */
export function focusOf(snapshot: MachineSnapshot): FocusTargetId | undefined {
  return snapshot.matches("on") ? snapshot.context.focus : undefined;
}

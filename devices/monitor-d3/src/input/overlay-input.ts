import { pressDialog, rotateDialog } from "../dialogs/dialog-reducer.js";
import { pressPanel, rotatePanel } from "../menus/panel-reducer.js";
import { enabledTarget } from "./focus.js";

import type { FocusTargetId } from "./focus-target.js";
import type { InputAssign, InputOutcome, InputView } from "./input-types.js";

/**
 * The knob while a dialog or a panel is open (D3-CTL-055, MN10 to MN24): the input goes to the
 * dialog reducer or the panel reducer instead of the elements of the main screen, which are not
 * focusable then (D3-SCR-076).
 */

/** The cursor after a panel or dialog closes: the element it was on, or the home of the mode when that element is gone (D3-SCR-066). */
export function restoredFocus(view: InputView): FocusTargetId | undefined {
  return enabledTarget(view.targets, view.focus)?.id ?? view.homeId;
}

/** An outcome of the overlay: a changed state is an effect and plays the key tone. */
function outcomeOf(
  effect: boolean,
  assign: InputAssign,
  raise: InputOutcome["raise"],
): InputOutcome {
  return { effect, tone: effect, assign, raise };
}

/**
 * One detent in the open dialog or panel.
 *
 * @param view - What the pipeline reads of the machine.
 * @param delta - `1` clockwise, `-1` counter-clockwise.
 * @returns The outcome, or `undefined` when no dialog or panel is open.
 */
export function overlayDetent(view: InputView, delta: -1 | 1): InputOutcome | undefined {
  if (view.dialog !== undefined) {
    const step = rotateDialog(view.dialog, delta);
    return outcomeOf(step.effect, { dialog: step.dialog }, step.events);
  }
  if (view.panel !== undefined) {
    const step = rotatePanel(view.menus, view.view, view.panel, delta);
    return outcomeOf(step.effect, { panel: step.panel }, step.events);
  }
  return undefined;
}

/**
 * A press of the navigation knob in the open dialog or panel; a panel that closes returns the
 * cursor to its element.
 *
 * @param view - What the pipeline reads of the machine.
 * @returns The outcome, or `undefined` when no dialog or panel is open.
 */
export function overlayPress(view: InputView): InputOutcome | undefined {
  if (view.dialog !== undefined) {
    const step = pressDialog(view.dialog, view.password);
    return outcomeOf(step.effect, { dialog: step.dialog }, step.events);
  }
  if (view.panel !== undefined) {
    const step = pressPanel(view.menus, view.view, view.panel);
    const assign: InputAssign =
      step.panel === undefined
        ? { panel: undefined, focus: restoredFocus(view) }
        : { panel: step.panel };
    return outcomeOf(step.effect, assign, step.events);
  }
  return undefined;
}

import { editedValue, enterEdit, stepEdit } from "./edit.js";
import { enabledTarget, focusAfterDetent } from "./focus.js";
import { activityOf } from "./key-matrix.js";
import { overlayDetent, overlayPress } from "./overlay-input.js";
import { slotOf } from "./soft-keys.js";

import type { HardKeyId, KeyId, MonitorD3Event, SoftKeyId } from "../machine/events.js";
import type { EditState } from "./edit.js";
import type { LiveField } from "./focus-target.js";
import type { InputAssign, InputOutcome, InputView } from "./input-types.js";

export type { InputAssign, InputOutcome, InputView } from "./input-types.js";

/** An input that does nothing at all: no tone, no event, no change (D3-CTL-023). */
export const NO_OUTCOME: InputOutcome = { effect: false, tone: false, assign: {}, raise: [] };

/** Whether a hard key has an effect in a state; the owner of the key supplies it (D3-CTL-030 to D3-CTL-042). */
export type KeyFunction = (view: InputView) => boolean;

/** The function of every hard key. */
export type KeyFunctions = Readonly<Record<HardKeyId, KeyFunction>>;

/** The function of a key that acts in every state in which the matrix lets it act (`lead`, `gain`, `nibp`, `menu`, `event`). */
const ALWAYS: KeyFunction = () => true;

/**
 * The effect of each hard key. The keys are routed through the matrix and raise their `key.<id>`
 * event. `lead` and `gain`, `nibp` and `menu` and `event` act wherever the matrix lets them: they
 * change the ECG1 choice or gain, start or stop a measurement, open, close or mark. The energy
 * keys, Charge and Shock act where the therapy facts of the view say so (a step that changes the
 * energy, a charge that starts, a stored charge); the tone of a press is played only for an effect
 * and never for Shock (D3-CTL-026). `alarmPause` acts once the lamp test is over (D3-ALM-009,
 * D3-ALM-142); the matrix keeps it inactive in AED mode.
 */
export const KEY_FUNCTIONS: KeyFunctions = {
  lead: ALWAYS,
  gain: ALWAYS,
  nibp: ALWAYS,
  alarmPause: (view) => view.view.alarmsRunning,
  event: ALWAYS,
  menu: ALWAYS,
  energyDown: (view) => view.view.therapy.canStepDown,
  energyUp: (view) => view.view.therapy.canStepUp,
  charge: (view) => view.view.therapy.canCharge,
  shock: (view) => view.view.therapy.canShock,
};

/** The keys that play no key tone even when they act: the Shock key (D3-CTL-026). The mode knob is not a key. */
const TONELESS_KEYS: readonly KeyId[] = ["shock"];

/** Whether a key is a soft key. */
function isSoftKey(key: KeyId): key is SoftKeyId {
  return key === "soft1" || key === "soft2" || key === "soft3";
}

/** An outcome with an effect; it plays the key tone. */
function effectOf(raise: readonly MonitorD3Event[], assign: InputAssign = {}): InputOutcome {
  return { effect: true, tone: true, assign, raise };
}

/**
 * A press of a key or soft key (D3-CTL-021 to D3-CTL-023, D3-CTL-025, D3-CTL-026, D3-CTL-030 to
 * D3-CTL-042): an input that is inactive in the mode does nothing at all. An input that acts ends an
 * edit of the main screen without applying it (D3-SCR-064, MN05). A soft key runs the
 * function of the label in its slot, a blank slot is inactive. A hard key raises its `key.<id>` event;
 * it has an effect, and so plays the key tone, only where its function says so.
 *
 * @param view - The mode, focus, targets and soft-key slots.
 * @param key - The key.
 * @param functions - The function of each hard key; the table of the device by default.
 * @returns What the press does.
 */
export function routeKeyPress(
  view: InputView,
  key: KeyId,
  functions: KeyFunctions = KEY_FUNCTIONS,
): InputOutcome {
  if (activityOf(key, view.mode) === "inactive") {
    return NO_OUTCOME;
  }
  const discard: InputAssign = view.edit === undefined ? {} : { edit: undefined };
  if (isSoftKey(key)) {
    const slot = slotOf(view.softKeys, key);
    return slot.labelKey === undefined ? NO_OUTCOME : effectOf([slot.event], discard);
  }
  const { [key]: keyFunction } = functions;
  const raise: readonly MonitorD3Event[] = [{ type: `key.${key}` }];
  const effect = keyFunction(view);
  return {
    effect,
    tone: effect && !TONELESS_KEYS.includes(key),
    assign: discard,
    raise,
  };
}

/** One detent of a live field (D3-PAC-020): the value steps at once and the event that applies it is raised; at a limit nothing changes. */
function detentInLiveEdit(live: LiveField, delta: -1 | 1): InputOutcome {
  const next = live.next(delta);
  return next === live.current ? NO_OUTCOME : effectOf([live.apply(next)]);
}

/** One detent in edit: the value steps, or stops at an end of its list, or the target is gone. */
function detentInEdit(view: InputView, edit: EditState, delta: -1 | 1): InputOutcome {
  const target = enabledTarget(view.targets, edit.targetId);
  if (target?.live !== undefined) {
    return detentInLiveEdit(target.live, delta);
  }
  if (target?.field === undefined) {
    return { ...NO_OUTCOME, assign: { edit: undefined } };
  }
  const next = stepEdit(edit, target.field.values.length, delta, target.field.wraps === true);
  return next === edit ? NO_OUTCOME : effectOf([], { edit: next });
}

/**
 * One detent of the navigation knob (D3-CTL-050, D3-CTL-053, D3-CTL-056, D3-CTL-057): with no field
 * in edit it moves the focus to the next or previous enabled target, wrapping at both ends; in edit
 * it steps the value and stops at the ends of its list. A detent that changes nothing (the only
 * enabled target is focused, a value at the end of its list) has no effect and plays no tone
 * (OQ-2407).
 *
 * @param view - The mode, focus, edit state and targets.
 * @param delta - `1` clockwise, `-1` counter-clockwise.
 * @returns What the detent does.
 */
export function routeDetent(view: InputView, delta: -1 | 1): InputOutcome {
  if (activityOf("navKnob.rotate", view.mode) === "inactive") {
    return NO_OUTCOME;
  }
  const overlay = overlayDetent(view, delta);
  if (overlay !== undefined) {
    return overlay;
  }
  if (view.edit !== undefined) {
    return detentInEdit(view, view.edit, delta);
  }
  const focus = focusAfterDetent(view.targets, view.focus, delta);
  if (focus === undefined || focus === view.focus) {
    return NO_OUTCOME;
  }
  return effectOf([], { focus });
}

/**
 * A press of the navigation knob (D3-CTL-051, D3-CTL-054): in edit it applies the value and leaves
 * edit; on a focused editable field it enters edit; on any other focused target it raises the
 * event of the target. Without an enabled focused target it does nothing.
 *
 * @param view - The mode, focus, edit state and targets.
 * @returns What the press does.
 */
export function routeKnobPress(view: InputView): InputOutcome {
  if (activityOf("navKnob.press", view.mode) === "inactive") {
    return NO_OUTCOME;
  }
  const overlay = overlayPress(view);
  if (overlay !== undefined) {
    return overlay;
  }
  if (view.edit !== undefined) {
    return pressInEdit(view, view.edit);
  }
  const target = enabledTarget(view.targets, view.focus);
  if (target === undefined) {
    return NO_OUTCOME;
  }
  const edit = enterEdit(target);
  if (edit !== undefined) {
    return effectOf([], { edit });
  }
  return target.select === undefined ? NO_OUTCOME : effectOf([target.select]);
}

/** A press while a field is in edit applies the value and leaves edit; a target that is gone ends the edit without an effect. */
function pressInEdit(view: InputView, edit: EditState): InputOutcome {
  const target = enabledTarget(view.targets, edit.targetId);
  if (target?.live !== undefined) {
    // D3-PAC-020: every detent applied its value, so the press only ends the edit.
    return effectOf([], { edit: undefined });
  }
  const value = target === undefined ? undefined : editedValue(edit, target);
  if (target?.field === undefined || value === undefined) {
    return { ...NO_OUTCOME, assign: { edit: undefined } };
  }
  return effectOf([target.field.apply(value)], { edit: undefined });
}

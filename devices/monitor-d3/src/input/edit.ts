import type { FieldValue, FocusTarget, FocusTargetId } from "./focus-target.js";

/** A field in edit: its target and the position in its list of values (D3-CTL-054). */
export interface EditState {
  readonly targetId: FocusTargetId;
  /** The index of the value that a press would apply. */
  readonly index: number;
}

/**
 * Enters edit on a focused editable field, on the value in force (D3-CTL-054); on the first value
 * when the value in force is not in the list.
 *
 * @param target - The focused target; it must have a field.
 * @returns The edit state, or `undefined` for a target that is not an editable field.
 */
export function enterEdit(target: FocusTarget): EditState | undefined {
  if (target.live !== undefined) {
    // D3-PAC-020: a live field has no list; its edit state only says that the field is in edit.
    return { targetId: target.id, index: 0 };
  }
  if (target.field === undefined) {
    return undefined;
  }
  const index = target.field.values.indexOf(target.field.current);
  return { targetId: target.id, index: Math.max(index, 0) };
}

/**
 * Steps the value of a field in edit by one detent (D3-CTL-054, D3-CTL-056, D3-CTL-057): clockwise
 * is the next value, counter-clockwise the previous; the value stops at the ends of its list.
 *
 * @param edit - The edit state.
 * @param count - The number of values of the field.
 * @param delta - One detent: `1` or `-1`.
 * @param wraps - A detent beyond an end goes round to the other end (the pacer mode, D3-PAC-023).
 * @returns The new edit state; the same one at an end of the list.
 */
export function stepEdit(edit: EditState, count: number, delta: -1 | 1, wraps = false): EditState {
  const last = Math.max(count - 1, 0);
  const moved = edit.index + delta;
  const index = wraps ? (moved + count) % Math.max(count, 1) : Math.min(Math.max(moved, 0), last);
  return index === edit.index ? edit : { ...edit, index };
}

/**
 * The value a press applies in edit.
 *
 * @param edit - The edit state.
 * @param target - The target in edit.
 * @returns The value at the position, or `undefined` for a target without a field or an index outside the list.
 */
export function editedValue(edit: EditState, target: FocusTarget): FieldValue | undefined {
  return target.field?.values.at(edit.index);
}

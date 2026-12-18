import type { FocusTarget, FocusTargetId } from "./focus-target.js";

/**
 * The enabled target with an id.
 *
 * @param targets - The focus targets.
 * @param id - The id, or `undefined` for none.
 * @returns The target, or `undefined` for no id, an unknown id or a disabled target.
 */
export function enabledTarget(
  targets: readonly FocusTarget[],
  id: FocusTargetId | undefined,
): FocusTarget | undefined {
  return targets.find((target) => target.enabled && target.id === id);
}

/**
 * The target that one detent moves the focus to (D3-CTL-053, D3-CTL-056): the next (`+1`,
 * clockwise) or previous (`-1`, counter-clockwise) enabled target of the list, wrapping from the last
 * to the first and from the first to the last. Without a focus (or with a focus that is no longer an
 * enabled target) the first detent clockwise focuses the first enabled target and counter-clockwise
 * the last.
 *
 * @param targets - The focus targets in the order of the knob.
 * @param focus - The focused target, or `undefined` for none.
 * @param delta - One detent: `1` clockwise, `-1` counter-clockwise.
 * @returns The id to focus, or `undefined` when no target is enabled.
 */
export function focusAfterDetent(
  targets: readonly FocusTarget[],
  focus: FocusTargetId | undefined,
  delta: -1 | 1,
): FocusTargetId | undefined {
  const enabled = targets.filter((target) => target.enabled);
  if (enabled.length === 0) {
    return undefined;
  }
  const index = enabled.findIndex((target) => target.id === focus);
  const start = index < 0 ? (delta === 1 ? -1 : 0) : index;
  const next = (start + delta + enabled.length) % enabled.length;
  return enabled.at(next)?.id;
}

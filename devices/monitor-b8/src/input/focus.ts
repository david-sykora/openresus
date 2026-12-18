import type { FocusTarget, FocusTargetId } from "./focus-target.js";

/**
 * The target at a point (B8-CTL-021): the first one whose rectangle contains it. Targets do not
 * overlap.
 *
 * @param targets - The focus targets.
 * @param x - Logical px of the screen.
 * @param y - Logical px of the screen.
 * @returns The target, or `undefined` for a point that no target covers.
 */
export function targetAt(
  targets: readonly FocusTarget[],
  x: number,
  y: number,
): FocusTarget | undefined {
  return targets.find(
    ({ rect }) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height,
  );
}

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
 * The target that one detent moves the focus to (B8-CTL-033, B8-CTL-037, B8-CTL-038): the next
 * (`+1`) or previous (`-1`) enabled target of the knob order, wrapping at both ends; a target that
 * the knob does not visit (the time box) is skipped. Without a focus the
 * first detent clockwise focuses the first enabled target and counter-clockwise the last
 * (B8-SCR-088).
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
  const enabled = targets.filter((target) => target.enabled && target.knob);
  if (enabled.length === 0) {
    return undefined;
  }
  const index = enabled.findIndex((target) => target.id === focus);
  const start = index < 0 ? (delta === 1 ? -1 : 0) : index;
  const next = (start + delta + enabled.length) % enabled.length;
  return enabled.at(next)?.id;
}

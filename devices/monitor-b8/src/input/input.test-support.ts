import type { TargetView } from "../machine/index.js";
import type { FocusTarget, TargetSource } from "./focus-target.js";
import type { ScreenPoint } from "./pointer.js";

/** A target at a place of the screen whose function is the Not Implemented notice. */
export function noticeTarget(
  id: string,
  x: number,
  y: number,
  enabled = true,
  size = 100,
): FocusTarget {
  return {
    id,
    rect: { x, y, width: size, height: size },
    enabled,
    knob: true,
    select: { type: "notice.show" },
  };
}

/** Four targets in a row: `a`, `b`, a disabled `c` and `d`, 100 px apart. */
export const FOUR_TARGETS: readonly FocusTarget[] = [
  noticeTarget("a", 100, 100),
  noticeTarget("b", 300, 100),
  noticeTarget("c", 500, 100, false),
  noticeTarget("d", 700, 100),
];

/** The point in the middle of a target of {@link FOUR_TARGETS}. */
export function centreOf(target: FocusTarget): ScreenPoint {
  return { x: target.rect.x + target.rect.width / 2, y: target.rect.y + target.rect.height / 2 };
}

/** A target source that always gives the same list. */
export function fixedTargets(targets: readonly FocusTarget[]): TargetSource<TargetView> {
  return () => targets;
}

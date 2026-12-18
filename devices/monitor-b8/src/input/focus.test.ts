import { describe, expect, it } from "vitest";

import { enabledTarget, focusAfterDetent, targetAt } from "./focus.js";
import { FOUR_TARGETS, noticeTarget } from "./input.test-support.js";

describe("focus targets", () => {
  it("B8-CTL-021 finds the target at a point, with the left and top edge in and the right and bottom edge out", () => {
    const [a] = FOUR_TARGETS;
    expect(targetAt(FOUR_TARGETS, 100, 100)).toBe(a);
    expect(targetAt(FOUR_TARGETS, 199, 199)).toBe(a);
    expect(targetAt(FOUR_TARGETS, 200, 150)).toBeUndefined();
    expect(targetAt(FOUR_TARGETS, 150, 200)).toBeUndefined();
    expect(targetAt(FOUR_TARGETS, 99, 150)).toBeUndefined();
    expect(targetAt(FOUR_TARGETS, 150, 99)).toBeUndefined();
    expect(targetAt([], 100, 100)).toBeUndefined();
  });

  it("B8-CTL-024 finds a disabled target at its point too: the caller decides that it takes no touch", () => {
    expect(targetAt(FOUR_TARGETS, 550, 150)?.id).toBe("c");
    expect(targetAt(FOUR_TARGETS, 550, 150)?.enabled).toBe(false);
  });

  it("B8-CTL-034 finds an enabled target by id and nothing for a disabled, unknown or missing id", () => {
    expect(enabledTarget(FOUR_TARGETS, "b")?.id).toBe("b");
    expect(enabledTarget(FOUR_TARGETS, "c")).toBeUndefined();
    expect(enabledTarget(FOUR_TARGETS, "x")).toBeUndefined();
    expect(enabledTarget(FOUR_TARGETS, undefined)).toBeUndefined();
  });

  it("B8-CTL-033 B8-CTL-037 the next and the previous enabled target wrap at both ends and skip a disabled one", () => {
    expect(focusAfterDetent(FOUR_TARGETS, "a", 1)).toBe("b");
    expect(focusAfterDetent(FOUR_TARGETS, "b", 1)).toBe("d");
    expect(focusAfterDetent(FOUR_TARGETS, "d", 1)).toBe("a");
    expect(focusAfterDetent(FOUR_TARGETS, "a", -1)).toBe("d");
    expect(focusAfterDetent(FOUR_TARGETS, "d", -1)).toBe("b");
    expect(focusAfterDetent(FOUR_TARGETS, "b", -1)).toBe("a");
  });

  it("B8-CTL-033 without a focus the first detent clockwise gives the first enabled target and counter-clockwise the last", () => {
    expect(focusAfterDetent(FOUR_TARGETS, undefined, 1)).toBe("a");
    expect(focusAfterDetent(FOUR_TARGETS, undefined, -1)).toBe("d");
    expect(focusAfterDetent(FOUR_TARGETS, "gone", 1)).toBe("a");
    expect(focusAfterDetent(FOUR_TARGETS, "c", 1)).toBe("a");
  });

  it("B8-CTL-037 a single enabled target gets every detent, and none gives no focus", () => {
    const one = [noticeTarget("only", 0, 0)];
    expect(focusAfterDetent(one, "only", 1)).toBe("only");
    expect(focusAfterDetent(one, "only", -1)).toBe("only");
    expect(focusAfterDetent([noticeTarget("x", 0, 0, false)], undefined, 1)).toBeUndefined();
    expect(focusAfterDetent([], "a", 1)).toBeUndefined();
  });
});

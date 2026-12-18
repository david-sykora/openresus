import { describe, expect, it } from "vitest";

import { enabledTarget, focusAfterDetent } from "./focus.js";
import { FOUR_TARGETS, noticeTarget } from "./input.test-support.js";

describe("MonitorD3 focus order", () => {
  it("D3-CTL-053 one detent clockwise moves the focus to the next enabled target and counter-clockwise to the previous one", () => {
    expect(focusAfterDetent(FOUR_TARGETS, "a", 1)).toBe("b");
    expect(focusAfterDetent(FOUR_TARGETS, "d", -1)).toBe("b");
  });

  it("D3-CTL-053 skips a disabled target in both directions", () => {
    expect(focusAfterDetent(FOUR_TARGETS, "b", 1)).toBe("d");
    expect(focusAfterDetent(FOUR_TARGETS, "d", -1)).toBe("b");
  });

  it("D3-CTL-056 wraps from the last target to the first and from the first to the last", () => {
    expect(focusAfterDetent(FOUR_TARGETS, "d", 1)).toBe("a");
    expect(focusAfterDetent(FOUR_TARGETS, "a", -1)).toBe("d");
  });

  it("D3-CTL-053 without a focus the first detent clockwise focuses the first enabled target and counter-clockwise the last", () => {
    expect(focusAfterDetent(FOUR_TARGETS, undefined, 1)).toBe("a");
    expect(focusAfterDetent(FOUR_TARGETS, undefined, -1)).toBe("d");
  });

  it("D3-CTL-053 a focus that is no longer an enabled target counts as no focus", () => {
    expect(focusAfterDetent(FOUR_TARGETS, "c", 1)).toBe("a");
    expect(focusAfterDetent(FOUR_TARGETS, "gone", -1)).toBe("d");
  });

  it("D3-CTL-053 gives no target when the list is empty or every target is disabled", () => {
    expect(focusAfterDetent([], "a", 1)).toBeUndefined();
    expect(focusAfterDetent([noticeTarget("x", false)], undefined, 1)).toBeUndefined();
  });

  it("D3-CTL-056 the only enabled target stays focused whichever way the knob turns", () => {
    const one = [noticeTarget("x"), noticeTarget("y", false)];
    expect(focusAfterDetent(one, "x", 1)).toBe("x");
    expect(focusAfterDetent(one, "x", -1)).toBe("x");
  });

  it("D3-CTL-054 finds only an enabled target by its id", () => {
    expect(enabledTarget(FOUR_TARGETS, "b")?.id).toBe("b");
    expect(enabledTarget(FOUR_TARGETS, "c")).toBeUndefined();
    expect(enabledTarget(FOUR_TARGETS, undefined)).toBeUndefined();
    expect(enabledTarget(FOUR_TARGETS, "zz")).toBeUndefined();
  });
});

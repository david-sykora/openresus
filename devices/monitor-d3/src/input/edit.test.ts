import { describe, expect, it } from "vitest";

import { editedValue, enterEdit, stepEdit } from "./edit.js";
import { fieldTarget, noticeTarget } from "./input.test-support.js";

describe("MonitorD3 editable field", () => {
  it("D3-CTL-054 a press on an editable field enters edit on the value in force", () => {
    const target = fieldTarget("level", [1, 2, 3, 4], 3);
    expect(enterEdit(target)).toEqual({ targetId: "level", index: 2 });
  });

  it("D3-CTL-054 edit starts on the first value when the value in force is not in the list", () => {
    expect(enterEdit(fieldTarget("level", [1, 2], 9))).toEqual({ targetId: "level", index: 0 });
  });

  it("D3-CTL-054 a target without a field has no edit", () => {
    expect(enterEdit(noticeTarget("a"))).toBeUndefined();
  });

  it("D3-CTL-054 D3-CTL-057 clockwise is the next value and counter-clockwise the previous, one value per detent", () => {
    const edit = { targetId: "level", index: 1 };
    expect(stepEdit(edit, 4, 1).index).toBe(2);
    expect(stepEdit(edit, 4, -1).index).toBe(0);
  });

  it("D3-CTL-056 a value in edit stops at the ends of its list: no wrap, the same state comes back", () => {
    const last = { targetId: "level", index: 3 };
    expect(stepEdit(last, 4, 1)).toBe(last);
    const first = { targetId: "level", index: 0 };
    expect(stepEdit(first, 4, -1)).toBe(first);
    const only = { targetId: "level", index: 0 };
    expect(stepEdit(only, 1, 1)).toBe(only);
  });

  it("D3-CTL-054 the value a press applies is the one at the position of the edit", () => {
    const target = fieldTarget("level", ["adult", "pediatric"], "adult");
    expect(editedValue({ targetId: "level", index: 1 }, target)).toBe("pediatric");
    expect(editedValue({ targetId: "level", index: 5 }, target)).toBeUndefined();
    expect(editedValue({ targetId: "a", index: 0 }, noticeTarget("a"))).toBeUndefined();
  });
});

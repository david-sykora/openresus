import { describe, expect, it } from "vitest";

import { sameData, stabilise } from "./stable.js";

describe("stable lists", () => {
  it("C3-SCR-097 keeps the objects that did not change and takes the new one for a changed element", () => {
    const before = [
      { field: "a", gain: 1 },
      { field: "b", gain: 1 },
    ];
    const after = stabilise(before, [
      { field: "a", gain: 1 },
      { field: "b", gain: 2 },
    ]);
    expect(after.at(0)).toBe(before.at(0));
    expect(after.at(1)).not.toBe(before.at(1));
    expect(after.at(1)).toEqual({ field: "b", gain: 2 });
  });

  it("C3-SCR-097 takes the new list when there is no previous one or the list grew", () => {
    const next = [{ field: "a" }];
    expect(stabilise(undefined, next)).toEqual(next);
    expect(stabilise([], [{ field: "a" }, { field: "b" }])).toEqual([
      { field: "a" },
      { field: "b" },
    ]);
  });

  it("C3-SCR-097 compares plain data by content", () => {
    expect(sameData({ a: [1, 2] }, { a: [1, 2] })).toBe(true);
    expect(sameData({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
  });
});

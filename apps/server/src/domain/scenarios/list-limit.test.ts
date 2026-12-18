import { describe, expect, it } from "vitest";

import { findLongList, MAX_LIST_ITEMS } from "./list-limit.js";

const listOf = (length: number): readonly unknown[] => Array.from({ length }, () => ({}));

describe("findLongList", () => {
  it("SI-04 accepts a list of exactly 50 items and finds one of 51 at its path", () => {
    expect(findLongList({ phases: listOf(MAX_LIST_ITEMS) })).toBeUndefined();
    expect(findLongList({ phases: listOf(MAX_LIST_ITEMS + 1) })).toEqual(["phases"]);
    expect(findLongList({ phases: [{}, { tasks: listOf(MAX_LIST_ITEMS + 1) }] })).toEqual([
      "phases",
      "1",
      "tasks",
    ]);
  });

  it("SI-04 a map may have any number of keys and a single value has no list", () => {
    const wide = Object.fromEntries(listOf(100).map((item, index) => [String(index), item]));

    expect(findLongList(wide)).toBeUndefined();
    expect(findLongList(null)).toBeUndefined();
    expect(findLongList("text")).toBeUndefined();
  });
});

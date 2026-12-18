import { describe, expect, it } from "vitest";

import { reuseUnchanged, samePicture } from "./reuse-unchanged.js";

interface Item {
  readonly name: string;
  readonly value: number;
}

const sameValue = (left: Item, right: Item): boolean =>
  left.name === right.name && left.value === right.value;

describe("reuseUnchanged", () => {
  it("gives the first draw as it is", () => {
    const next = [{ name: "a", value: 1 }];
    expect(reuseUnchanged(undefined, next, sameValue)).toEqual(next);
  });

  it("keeps the previous object of an item whose picture did not change and takes the new object of one that did", () => {
    const previous = [
      { name: "a", value: 1 },
      { name: "b", value: 2 },
    ];
    const next = [
      { name: "a", value: 1 },
      { name: "b", value: 3 },
    ];
    const result = reuseUnchanged(previous, next, sameValue);
    expect(result[0]).toBe(previous[0]);
    expect(result[1]).toBe(next[1]);
  });

  it("takes the new item for a place the previous draw did not have", () => {
    const previous = [{ name: "a", value: 1 }];
    const next = [
      { name: "a", value: 1 },
      { name: "b", value: 2 },
    ];
    const result = reuseUnchanged(previous, next, sameValue);
    expect(result).toHaveLength(2);
    expect(result[0]).toBe(previous[0]);
    expect(result[1]).toBe(next[1]);
  });

  it("drops the places that the new draw does not have", () => {
    const previous = [
      { name: "a", value: 1 },
      { name: "b", value: 2 },
    ];
    expect(reuseUnchanged(previous, [{ name: "a", value: 1 }], sameValue)).toHaveLength(1);
  });
});

describe("samePicture", () => {
  it("is true for views with the same data and false when a field differs or is missing", () => {
    expect(samePicture({ a: 1, b: "x" }, { a: 1, b: "x" })).toBe(true);
    expect(samePicture({ a: 1, b: "x" }, { a: 2, b: "x" })).toBe(false);
    expect(samePicture({ a: 1, b: undefined }, { a: 1, b: "x" })).toBe(false);
  });
});

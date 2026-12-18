import { describe, expect, it } from "vitest";

import { interpolate, isParamValues } from "./interpolate.js";

// Marks every number so the tests can see which values went through the formatter.
const markNumber = (value: number): string => `<${String(value)}>`;

describe("interpolate", () => {
  it("replaces placeholders with strings and numbers", () => {
    expect(interpolate("{a} has {count} items", { a: "Ann", count: 3 }, markNumber)).toBe(
      "Ann has <3> items",
    );
  });

  it("replaces every occurrence of a placeholder", () => {
    expect(interpolate("{a}-{a}", { a: "x" }, markNumber)).toBe("x-x");
  });

  it("leaves text without params unchanged", () => {
    expect(interpolate("{a} stays", undefined, markNumber)).toBe("{a} stays");
    expect(interpolate("plain", {}, markNumber)).toBe("plain");
  });

  it("leaves a placeholder without a value as written", () => {
    expect(interpolate("{a} and {b}", { a: "x" }, markNumber)).toBe("x and {b}");
  });

  it("does not read inherited object properties", () => {
    expect(interpolate("{constructor} {toString}", {}, markNumber)).toBe(
      "{constructor} {toString}",
    );
  });

  it("formats number values with the formatter and keeps strings as given", () => {
    expect(interpolate("{count}", { count: 1.5 }, markNumber)).toBe("<1.5>");
    expect(interpolate("{count}", { count: 0 }, markNumber)).toBe("<0>");
    expect(interpolate("{name}", { name: "1.5" }, markNumber)).toBe("1.5");
  });

  it("does not interpret syntax other than placeholders", () => {
    expect(interpolate("{ a } {1} $1 $&", { a: "x" }, markNumber)).toBe("{ a } {1} $1 $&");
  });
});

describe("isParamValues", () => {
  it("accepts objects of strings and numbers", () => {
    expect(isParamValues({})).toBe(true);
    expect(isParamValues({ a: "x", count: 2 })).toBe(true);
  });

  it("rejects other values", () => {
    expect(isParamValues(undefined)).toBe(false);
    expect(isParamValues(null)).toBe(false);
    expect(isParamValues("a")).toBe(false);
    expect(isParamValues({ a: true })).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { LayoutSvgError } from "./errors.js";
import { parseNumber, parseNumberList } from "./numbers.js";

describe("parseNumber", () => {
  it("reads plain decimals, signs and exponents", () => {
    expect(parseNumber("12")).toBe(12);
    expect(parseNumber("-0.5")).toBe(-0.5);
    expect(parseNumber("+.25")).toBe(0.25);
    expect(parseNumber("1e-3")).toBe(0.001);
    expect(parseNumber("2.5E+2")).toBe(250);
  });

  it("rejects units, hex, words, empty text and non-finite values", () => {
    for (const text of ["", "10mm", "0x10", "abc", "1.2.3", "Infinity", "1e999", " 1", "--1"]) {
      expect(parseNumber(text), text).toBeUndefined();
    }
  });
});

describe("parseNumberList", () => {
  it("splits on whitespace and commas", () => {
    expect(parseNumberList(" 1, 2  3,4 ", "list")).toEqual([1, 2, 3, 4]);
  });

  it("returns an empty list for empty text", () => {
    expect(parseNumberList("   ", "list")).toEqual([]);
  });

  it("names the context and the token of an invalid number", () => {
    expect(() => parseNumberList("1 x", "points")).toThrow(LayoutSvgError);
    expect(() => parseNumberList("1 x", "points")).toThrow('invalid number "x" in points');
  });
});

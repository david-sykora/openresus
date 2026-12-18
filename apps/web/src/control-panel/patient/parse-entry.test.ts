import { describe, expect, it } from "vitest";

import { parseEntryNumber } from "./parse-entry.js";

describe("parse-entry", () => {
  it("accepts integers, decimals and a comma decimal mark", () => {
    expect(parseEntryNumber("98")).toBe(98);
    expect(parseEntryNumber(" 36.8 ")).toBe(36.8);
    expect(parseEntryNumber("5,1")).toBe(5.1);
    expect(parseEntryNumber("-2")).toBe(-2);
  });

  it("rejects empty, incomplete and non-numeric text", () => {
    expect(parseEntryNumber("")).toBeUndefined();
    expect(parseEntryNumber("   ")).toBeUndefined();
    expect(parseEntryNumber("-")).toBeUndefined();
    expect(parseEntryNumber(".")).toBeUndefined();
    expect(parseEntryNumber("12.")).toBeUndefined();
    expect(parseEntryNumber("12a")).toBeUndefined();
    expect(parseEntryNumber("1 2")).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";

import { PLURAL_CATEGORIES, isPluralCategory } from "./plural.js";

describe("isPluralCategory", () => {
  it("accepts every Intl.PluralRules category and nothing else", () => {
    for (const name of ["zero", "one", "two", "few", "many", "other"]) {
      expect(isPluralCategory(name)).toBe(true);
    }
    expect(isPluralCategory("three")).toBe(false);
    expect(isPluralCategory("")).toBe(false);
    expect(isPluralCategory("constructor")).toBe(false);
  });

  it("lists the categories in CLDR order", () => {
    expect(PLURAL_CATEGORIES).toEqual(["zero", "one", "two", "few", "many", "other"]);
  });
});

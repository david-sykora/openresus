import { describe, expect, it } from "vitest";

import { I18nCodegenError } from "./errors.js";
import { isValidLocale, requiredPluralCategories } from "./plural.js";

describe("isValidLocale", () => {
  it("accepts language tags and rejects malformed ones", () => {
    expect(isValidLocale("en")).toBe(true);
    expect(isValidLocale("cs")).toBe(true);
    expect(isValidLocale("pt-BR")).toBe(true);
    expect(isValidLocale("not a locale")).toBe(false);
    expect(isValidLocale("")).toBe(false);
  });
});

describe("requiredPluralCategories", () => {
  it("requires one and other for English", () => {
    expect(requiredPluralCategories("en")).toEqual(["one", "other"]);
  });

  it("requires one, few, many and other for Czech", () => {
    expect(requiredPluralCategories("cs")).toEqual(["one", "few", "many", "other"]);
  });

  it("requires only other for a language without plural forms", () => {
    expect(requiredPluralCategories("ja")).toEqual(["other"]);
  });

  it("rejects an invalid locale with a codegen error", () => {
    expect(() => requiredPluralCategories("not a locale")).toThrow(I18nCodegenError);
  });
});

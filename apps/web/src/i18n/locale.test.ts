import { describe, expect, it } from "vitest";

import { resolveLocale } from "./locale.js";

const AVAILABLE = ["en", "cs", "uk"] as const;

describe("resolveLocale", () => {
  it("picks an exactly matching language", () => {
    expect(resolveLocale(["cs"], AVAILABLE)).toBe("cs");
  });

  it("matches a regional tag by its language", () => {
    expect(resolveLocale(["cs-CZ"], AVAILABLE)).toBe("cs");
  });

  it("ignores the case of the tag", () => {
    expect(resolveLocale(["CS"], AVAILABLE)).toBe("cs");
  });

  it("follows the order of preference and skips unavailable languages", () => {
    expect(resolveLocale(["de-AT", "cs", "en"], AVAILABLE)).toBe("cs");
    expect(resolveLocale(["en-GB", "cs"], AVAILABLE)).toBe("en");
  });

  it("falls back to English when no preferred language is available", () => {
    expect(resolveLocale(["de", "fr-CA"], AVAILABLE)).toBe("en");
  });

  it("falls back to English without preferences", () => {
    expect(resolveLocale([], AVAILABLE)).toBe("en");
  });

  it("gives Ukrainian for uk and uk-UA", () => {
    expect(resolveLocale(["uk"], AVAILABLE)).toBe("uk");
    expect(resolveLocale(["uk-UA"], AVAILABLE)).toBe("uk");
    expect(resolveLocale(["ru", "uk-UA", "en"], AVAILABLE)).toBe("uk");
  });
});

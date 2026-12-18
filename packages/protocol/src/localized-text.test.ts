import { describe, expect, it } from "vitest";

import {
  LocalizedTextSchema,
  MAX_LOCALIZED_TEXT_LENGTH,
  TEXT_LOCALES,
  TextLocaleSchema,
  resolveLocalizedText,
} from "./localized-text.js";

describe("TEXT_LOCALES", () => {
  it("lists English first, then Czech and Ukrainian, and TextLocaleSchema derives from the list", () => {
    expect(TEXT_LOCALES).toEqual(["en", "cs", "uk"]);
    expect(TextLocaleSchema.options).toEqual([...TEXT_LOCALES]);
  });

  it.each(["en", "cs", "uk"])("TextLocaleSchema accepts %s", (locale) => {
    expect(TextLocaleSchema.safeParse(locale).success).toBe(true);
  });

  it.each(["de", "EN", "en-US", "ua", "UK", "", null, 1])(
    "TextLocaleSchema rejects %j",
    (locale) => {
      expect(TextLocaleSchema.safeParse(locale).success).toBe(false);
    },
  );
});

describe("LocalizedTextSchema", () => {
  it.each([
    ["English only", { en: "Start CPR" }],
    ["English and Czech", { en: "Start CPR", cs: "Zahájit KPR" }],
    ["English and Ukrainian", { en: "Start CPR", uk: "Розпочати СЛР" }],
    ["all three languages", { en: "Start CPR", cs: "Zahájit KPR", uk: "Розпочати СЛР" }],
    ["the longest texts", { en: "x".repeat(200), cs: "y".repeat(200) }],
    ["the shortest texts", { en: "x", cs: "y" }],
  ])("accepts %s", (_label, value) => {
    expect(LocalizedTextSchema.parse(value)).toEqual(value);
  });

  it.each([
    ["no English text", { cs: "Zahájit KPR" }],
    ["an empty English text", { en: "" }],
    ["an English text of 201 characters", { en: "x".repeat(MAX_LOCALIZED_TEXT_LENGTH + 1) }],
    ["an empty Czech text", { en: "x", cs: "" }],
    ["an empty Ukrainian text", { en: "x", uk: "" }],
    [
      "a Ukrainian text of 201 characters",
      { en: "x", uk: "y".repeat(MAX_LOCALIZED_TEXT_LENGTH + 1) },
    ],
    ["no English text but a Ukrainian one", { uk: "Розпочати СЛР" }],
    ["a Czech text of 201 characters", { en: "x", cs: "y".repeat(MAX_LOCALIZED_TEXT_LENGTH + 1) }],
    ["another language", { en: "x", de: "y" }],
    ["a plain string", "Start CPR"],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(LocalizedTextSchema.safeParse(value).success).toBe(false);
  });
});

describe("resolveLocalizedText", () => {
  it("gives the English text for en and the Czech text for cs", () => {
    const text = { en: "Start CPR", cs: "Zahájit KPR" };

    expect(resolveLocalizedText(text, "en")).toBe("Start CPR");
    expect(resolveLocalizedText(text, "cs")).toBe("Zahájit KPR");
  });

  it("gives the Ukrainian text for uk and English, not Czech, when there is none", () => {
    expect(
      resolveLocalizedText({ en: "Start CPR", cs: "Zahájit KPR", uk: "Розпочати СЛР" }, "uk"),
    ).toBe("Розпочати СЛР");
    expect(resolveLocalizedText({ en: "Start CPR", cs: "Zahájit KPR" }, "uk")).toBe("Start CPR");
  });

  it("falls back to English when the text has no Czech version", () => {
    expect(resolveLocalizedText({ en: "Start CPR" }, "cs")).toBe("Start CPR");
    expect(resolveLocalizedText({ en: "Start CPR" }, "en")).toBe("Start CPR");
  });
});

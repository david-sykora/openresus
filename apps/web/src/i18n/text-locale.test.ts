import { describe, expect, it } from "vitest";

import { textLocaleOf } from "./text-locale.js";

describe("textLocaleOf", () => {
  it.each(["en", "cs", "uk"])("keeps the app language %s", (locale) => {
    expect(textLocaleOf(locale)).toBe(locale);
  });

  it.each(["de", "", "EN", "cs-CZ", "uk-UA", "sk"])(
    "maps the language %j outside TEXT_LOCALES to English",
    (locale) => {
      expect(textLocaleOf(locale)).toBe("en");
    },
  );
});

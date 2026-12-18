import { describe, expect, it } from "vitest";

import { catalogues } from "./catalogues.generated.js";
import { createTranslator } from "./translator.js";

describe("catalogues", () => {
  it("exposes the English, Czech and Ukrainian catalogues", () => {
    expect(Object.keys(catalogues).sort()).toEqual(["cs", "en", "uk"]);
  });

  it("holds the common namespace with the same app name in both locales", () => {
    const en = createTranslator({ locale: "en", catalogues });
    const cs = createTranslator({ locale: "cs", catalogues });
    expect(en.t("common.app.name")).toBe("OpenResus");
    expect(cs.t("common.app.name")).toBe("OpenResus");
  });

  it("has the English tagline", () => {
    expect(createTranslator({ locale: "en", catalogues }).t("common.app.tagline")).toBe(
      "Resuscitation training simulator",
    );
  });

  it("has the Czech tagline", () => {
    expect(createTranslator({ locale: "cs", catalogues }).t("common.app.tagline")).toBe(
      "Simulátor pro výcvik resuscitace",
    );
  });

  it("has the Ukrainian tagline", () => {
    expect(createTranslator({ locale: "uk", catalogues }).t("common.app.tagline")).toBe(
      "Симулятор для тренування реанімації",
    );
  });

  it("names all three languages in every locale", () => {
    for (const locale of ["en", "cs", "uk"]) {
      const translator = createTranslator({ locale, catalogues });
      expect(translator.t("common.language.en")).toBe("English");
      expect(translator.t("common.language.cs")).toBe("Čeština");
      expect(translator.t("common.language.uk")).toBe("Українська");
    }
  });
});

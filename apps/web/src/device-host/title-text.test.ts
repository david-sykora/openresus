import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { titleText } from "./title-text.js";

describe("device title text", () => {
  it("translates a key without placeholders", () => {
    expect(titleText(createTranslator({ locale: "en", catalogues }), "common.app.name")).toBe(
      "OpenResus",
    );
    expect(titleText(createTranslator({ locale: "cs", catalogues }), "common.app.tagline")).toBe(
      "Simulátor pro výcvik resuscitace",
    );
  });

  it("shows the key itself when the text needs parameters", () => {
    expect(
      titleText(
        createTranslator({ locale: "en", catalogues }),
        "common.deviceHost.error.unknownDevice",
      ),
    ).toBe("common.deviceHost.error.unknownDevice");
  });
});

import { cleanup, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues } from "@openresus/i18n";

import { createReactiveTranslator } from "./reactive-translator.js";
import { TranslatorContext, useTranslator } from "./translator-context.js";

import type { Component } from "solid-js";

const Label: Component = () => {
  const { t } = useTranslator();
  return <p>{t("common.language.label")}</p>;
};

afterEach(() => {
  cleanup();
});

describe("reactive translator", () => {
  it("changes the text when the locale changes, without a reload", () => {
    const [locale, setLocale] = createSignal("en");
    const translator = createReactiveTranslator(locale, () => catalogues);
    render(() => (
      <TranslatorContext.Provider value={translator}>
        <Label />
      </TranslatorContext.Provider>
    ));
    expect(screen.getByText("Language")).toBeTruthy();
    setLocale("cs");
    expect(screen.getByText("Jazyk")).toBeTruthy();
    expect(translator.locale).toBe("cs");
  });
});

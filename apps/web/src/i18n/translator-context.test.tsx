import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { TranslatorContext, useTranslator } from "./translator-context.js";

import type { Component } from "solid-js";

const Tagline: Component = () => {
  const { t } = useTranslator();
  return <p>{t("common.app.tagline")}</p>;
};

afterEach(() => {
  cleanup();
});

describe("useTranslator", () => {
  it("uses English without a provider", () => {
    render(() => <Tagline />);
    expect(screen.getByText("Resuscitation training simulator")).toBeTruthy();
  });

  it("uses the translator of the provider", () => {
    const czech = createTranslator({ locale: "cs", catalogues });
    render(() => (
      <TranslatorContext.Provider value={czech}>
        <Tagline />
      </TranslatorContext.Provider>
    ));
    expect(screen.getByText("Simulátor pro výcvik resuscitace")).toBeTruthy();
  });
});

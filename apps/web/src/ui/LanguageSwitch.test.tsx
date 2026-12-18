import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LocaleContext } from "../i18n/locale-choice.js";
import { declarationsOf } from "../styles/css-rules.test-support.js";
import { LanguageSwitch } from "./LanguageSwitch.js";
import SELECT from "./Select.module.css?raw";

import type { LocaleChoice } from "../i18n/locale-choice.js";

afterEach(() => {
  cleanup();
});

function choice(setLocale: (locale: string) => void): LocaleChoice {
  return { locale: () => "cs", refusals: () => 0, setLocale };
}

describe("LK-05 LanguageSwitch globe", () => {
  it("LK-05 is a native select named by the language label, with a hidden label", () => {
    const { container } = render(() => <LanguageSwitch variant="globe" />);
    const select = screen.getByRole("combobox", { name: "Language" });
    expect(select.tagName).toBe("SELECT");
    expect(container.querySelector("label")?.className).toContain("hiddenLabel");
    expect([...select.querySelectorAll("option")].map((option) => option.textContent)).toEqual([
      "English",
      "Čeština",
      "Українська",
    ]);
  });

  it("LK-05 draws a globe icon before the select and a chevron after it, both hidden", () => {
    const { container } = render(() => <LanguageSwitch variant="globe" />);
    const box = container.querySelector("select")?.parentElement;
    expect(box?.className).toContain("globeBox");
    expect(box?.firstElementChild?.getAttribute("data-icon")).toBe("globe");
    expect(box?.lastElementChild?.getAttribute("data-icon")).toBe("chevron-down");
    expect(container.querySelector("select")?.className).toContain("globe");
  });

  it("LK-05 hides both icons from assistive technology and sizes them 18 and 16 px", () => {
    const { container } = render(() => <LanguageSwitch variant="globe" />);
    const icons = [...container.querySelectorAll("svg")];
    expect(icons.map((icon) => icon.getAttribute("aria-hidden"))).toEqual(["true", "true"]);
    expect(icons.map((icon) => icon.getAttribute("width"))).toEqual(["18", "16"]);
  });

  it("LK-05 reports a chosen language to the locale choice", () => {
    const setLocale = vi.fn();
    render(() => (
      <LocaleContext.Provider value={choice(setLocale)}>
        <LanguageSwitch variant="globe" />
      </LocaleContext.Provider>
    ));
    fireEvent.change(screen.getByRole("combobox", { name: "Language" }), {
      target: { value: "uk" },
    });
    expect(setLocale).toHaveBeenCalledWith("uk");
  });

  it("LK-05 takes an id of its own, so two switches can stand on one page", () => {
    render(() => (
      <div>
        <LanguageSwitch compact />
        <LanguageSwitch variant="globe" id="language-globe" />
      </div>
    ));
    const ids = screen.getAllByRole("combobox").map((select) => select.id);
    expect(ids).toEqual(["language", "language-globe"]);
  });

  it("LK-05 keeps the default select without icons or a visible change", () => {
    const { container } = render(() => <LanguageSwitch />);
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector("select")?.className).not.toContain("globe");
    expect(container.querySelector("label")?.className).not.toContain("hiddenLabel");
    expect(container.querySelector("select")?.parentElement?.className).toContain("plainBox");
    cleanup();
    const compact = render(() => <LanguageSwitch compact />);
    expect(compact.container.querySelector("label")?.className).toContain("hiddenLabel");
  });

  it("LK-05 draws the globe select transparent, borderless and 44 px high with room for both icons", () => {
    const globe = declarationsOf(SELECT, ".globe");
    expect(globe.get("background-color")).toBe("transparent");
    expect(globe.get("border")).toBe("0");
    expect(globe.get("height")).toBe("var(--control-md)");
    expect(globe.get("font-size")).toBe("0.9375rem");
    expect(globe.get("font-weight")).toBe("600");
    expect(globe.get("padding")).toBe("0 1.875rem 0 2.125rem");
    expect(globe.get("min-width")).toBe("0");
    expect(declarationsOf(SELECT, ".globeIcon").get("pointer-events")).toBe("none");
    expect(declarationsOf(SELECT, ".chevronIcon").get("pointer-events")).toBe("none");
    expect(declarationsOf(SELECT, ".globe:focus-visible").get("outline")).toBe(
      "var(--focus-ring-width) solid var(--color-ink)",
    );
    expect(declarationsOf(SELECT, ".plainBox").get("display")).toBe("contents");
  });
});

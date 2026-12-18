import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FullCatalogues } from "../i18n/catalogues.test-support.js";
import { declarationsOf } from "../styles/css-rules.test-support.js";
import { RouteBusy, RouteFailed } from "./RouteStatus.js";
import STATUS from "./RouteStatus.module.css?raw";

afterEach(cleanup);

describe("route status", () => {
  it.each([
    ["en", "Loading the page"],
    ["cs", "Načítání stránky"],
  ])("LB-02 names the busy state in %s and marks it busy", (locale, name) => {
    render(() => (
      <FullCatalogues locale={locale}>
        <RouteBusy />
      </FullCatalogues>
    ));
    const busy = screen.getByRole("status", { name });
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(busy.textContent).toBe("");
  });

  it.each([
    ["en", "The page could not be loaded.", "Try again"],
    ["cs", "Stránku se nepodařilo načíst.", "Zkusit znovu"],
  ])("LB-02 says in %s that the page failed and offers the action", (locale, message, action) => {
    const onRetry = vi.fn();
    render(() => (
      <FullCatalogues locale={locale}>
        <RouteFailed onRetry={onRetry} />
      </FullCatalogues>
    ));
    expect(screen.getByRole("alert").textContent).toContain(message);
    fireEvent.click(screen.getByRole("button", { name: action }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("LB-02 fills the page with the background and the text colour of the theme tokens, so it reads in both themes", () => {
    const page = declarationsOf(STATUS, ".page");
    expect(page.get("height")).toBe("100%");
    expect(page.get("background-color")).toBe("var(--color-bg)");
    expect(page.get("color")).toBe("var(--color-text)");
  });

  it("LB-02 turns the indicator, and stops turning it for a viewer who prefers reduced motion", () => {
    expect(declarationsOf(STATUS, ".indicator").get("animation")).toContain("infinite");
    const reduced =
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.indicator \{\s*animation: none;/u;
    expect(reduced.test(STATUS)).toBe(true);
  });
});

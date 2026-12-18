import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { THEME_STORAGE_KEY } from "../theme/theme-store.js";
import { FlipQuery, RecordingStore, themeServices } from "../theme/theme.test-support.js";
import { ThemeProvider } from "../theme/ThemeProvider.js";
import { ThemeToggle } from "./ThemeToggle.js";
import TOGGLE from "./ThemeToggle.module.css?raw";

afterEach(() => {
  cleanup();
});

function renderToggle(prefersLight: boolean, store: RecordingStore): void {
  render(() => (
    <ThemeProvider services={themeServices(new FlipQuery(prefersLight), store)}>
      <ThemeToggle />
    </ThemeProvider>
  ));
}

function icon(): string | null {
  return document.querySelector("svg")?.getAttribute("data-icon") ?? null;
}

describe("theme toggle", () => {
  it("shows a moon and offers dark mode while the theme is light", () => {
    renderToggle(true, new RecordingStore());
    expect(screen.getByRole("button", { name: "Switch to dark mode" })).toBeTruthy();
    expect(icon()).toBe("moon");
  });

  it("shows a sun and offers light mode while the theme is dark", () => {
    renderToggle(false, new RecordingStore());
    expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeTruthy();
    expect(icon()).toBe("sun");
  });

  it("switches icon and name at once and stores the choice", () => {
    const store = new RecordingStore();
    renderToggle(true, store);
    fireEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
    expect(icon()).toBe("sun");
    expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeTruthy();
    expect(store.values.get(THEME_STORAGE_KEY)).toBe("dark");
    fireEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(icon()).toBe("moon");
    expect(store.values.get(THEME_STORAGE_KEY)).toBe("light");
  });

  it("hides the icon from assistive technology", () => {
    renderToggle(true, new RecordingStore());
    expect(document.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("outside a provider offers light mode and ignores a press", () => {
    render(() => <ThemeToggle />);
    fireEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(icon()).toBe("sun");
  });

  it("is a plain button that does not submit a form", () => {
    renderToggle(true, new RecordingStore());
    expect(screen.getByRole("button").getAttribute("type")).toBe("button");
  });
});

describe("LK-05 icon theme toggle", () => {
  function renderIcon(prefersLight: boolean): void {
    render(() => (
      <ThemeProvider services={themeServices(new FlipQuery(prefersLight), new RecordingStore())}>
        <ThemeToggle variant="icon" />
      </ThemeProvider>
    ));
  }

  it("LK-05 shows an outlined moon and the dark-mode name while the theme is light", () => {
    renderIcon(true);
    const button = screen.getByRole("button", { name: "Switch to dark mode" });
    expect(button.className).toContain("iconOnly");
    const moon = button.querySelector("svg");
    expect(moon?.getAttribute("data-icon")).toBe("moon");
    expect(moon?.getAttribute("aria-hidden")).toBe("true");
    expect(moon?.getAttribute("width")).toBe("20");
    expect(moon?.getAttribute("fill")).toBe("none");
  });

  it("LK-05 shows an outlined sun and the light-mode name while the theme is dark, and switches on press", () => {
    renderIcon(false);
    const button = screen.getByRole("button", { name: "Switch to light mode" });
    expect(button.querySelector("svg")?.getAttribute("data-icon")).toBe("sun");
    expect(button.querySelector("svg")?.getAttribute("fill")).toBe("none");
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: "Switch to dark mode" })).toBeTruthy();
    expect(document.querySelector("svg")?.getAttribute("data-icon")).toBe("moon");
  });

  it("LK-05 keeps the default look with the filled icon when no variant is given", () => {
    renderToggle(true, new RecordingStore());
    const button = screen.getByRole("button", { name: "Switch to dark mode" });
    expect(button.className).not.toContain("iconOnly");
    expect(button.querySelector("svg")?.getAttribute("fill")).toBeNull();
  });

  it("LK-05 draws the icon button 44 px square without a surface or a border", () => {
    expect(declarationsOf(TOGGLE, ".toggle").get("width")).toBe("var(--control-md)");
    expect(declarationsOf(TOGGLE, ".toggle").get("height")).toBe("var(--control-md)");
    const only = declarationsOf(TOGGLE, ".iconOnly");
    expect(only.get("background-color")).toBe("transparent");
    expect(only.get("border")).toBe("0");
    expect(only.get("color")).toBe("var(--color-ink)");
    expect(declarationsOf(TOGGLE, ".iconOnly:focus-visible").get("outline")).toBe(
      "var(--focus-ring-width) solid var(--color-ink)",
    );
  });
});

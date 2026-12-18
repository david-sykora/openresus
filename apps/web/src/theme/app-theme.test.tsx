import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { App } from "../App.js";
import { ROUTE_PRELOAD_TIMEOUT_MS, preloadCatalogues } from "../routes/route.test-support.js";
import { THEME_STORAGE_KEY } from "./theme-store.js";
import { FlipQuery, RecordingStore, themeServices } from "./theme.test-support.js";

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

function pageTheme(): string | null {
  return document.documentElement.getAttribute("data-theme");
}

beforeAll(async () => {
  // Lazy routes and the code of an action import their modules when used; Vite transforms them on first use (LB-01, LB-04).
  await import("../routes/DevLayoutPage.js");
  await preloadCatalogues();
}, ROUTE_PRELOAD_TIMEOUT_MS);

beforeEach(() => {
  visit("/");
});

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.lang = "";
});

describe("app theme", () => {
  it("the landing page follows a light operating system", async () => {
    render(() => <App services={themeServices(new FlipQuery(true), new RecordingStore())} />);
    await screen.findByRole("button", { name: "Switch to dark mode" });
    expect(pageTheme()).toBe("light");
  });

  it("DS-12 the component gallery follows a light viewer", async () => {
    visit("/dev/ui");
    render(() => <App services={themeServices(new FlipQuery(true), new RecordingStore())} />);
    await screen.findByRole("heading", { name: "Component gallery" });
    expect(pageTheme()).toBe("light");
  });

  it("DS-12 the gallery follows a dark viewer", async () => {
    visit("/dev/ui");
    render(() => <App services={themeServices(new FlipQuery(false), new RecordingStore())} />);
    await screen.findByRole("heading", { name: "Component gallery" });
    expect(pageTheme()).toBe("dark");
  });

  it("DS-12 leaving a light landing page for a device route shows the dark theme", async () => {
    const store = new RecordingStore();
    store.setItem(THEME_STORAGE_KEY, "light");
    render(() => <App services={themeServices(new FlipQuery(true), store)} />);
    await screen.findByRole("button", { name: "Switch to dark mode" });
    expect(pageTheme()).toBe("light");
    cleanup();
    visit("/dev/layout/monitor-l15");
    render(() => <App services={themeServices(new FlipQuery(true), store)} />);
    await screen.findByTestId("fixed-stage");
    expect(pageTheme()).toBe("dark");
  });

  it("the landing toggle switches the page theme and stores the choice", async () => {
    const store = new RecordingStore();
    render(() => <App services={themeServices(new FlipQuery(true), store)} />);
    fireEvent.click(await screen.findByRole("button", { name: "Switch to dark mode" }));
    expect(pageTheme()).toBe("dark");
    expect(store.values.get(THEME_STORAGE_KEY)).toBe("dark");
    expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeTruthy();
  });

  it("names the toggle in Czech", async () => {
    const store = new RecordingStore();
    store.setItem("openresus.locale", "cs");
    render(() => <App services={themeServices(new FlipQuery(true), store)} />);
    expect(await screen.findByRole("button", { name: "Přepnout na tmavý režim" })).toBeTruthy();
  });
});

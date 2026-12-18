import { cleanup, fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { App } from "../App.js";
import { createTestDevice } from "../device-host/device.test-support.js";
import { createTestServices } from "../device-host/services.test-support.js";
import { THEME_STORAGE_KEY } from "../theme/theme-store.js";
import { FlipQuery, RecordingStore } from "../theme/theme.test-support.js";
import { ROUTE_PRELOAD_TIMEOUT_MS, preloadCatalogues, routeLoaded } from "./route.test-support.js";

import type { AppServices } from "../services/app-services.js";

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

function pageTheme(): string | null {
  return document.documentElement.getAttribute("data-theme");
}

/** Services of a viewer whose system is light (`prefersLight`) and whose stored choice is `stored`. */
function viewerServices(prefersLight: boolean, stored?: string): AppServices {
  const store = new RecordingStore();
  if (stored !== undefined) {
    store.setItem(THEME_STORAGE_KEY, stored);
  }
  const base = createTestServices({ devices: [createTestDevice().definition] }).services;
  return { ...base, matchMedia: () => new FlipQuery(prefersLight), localStore: store };
}

beforeAll(async () => {
  // Lazy routes import their modules when opened; Vite transforms them on first use (LB-01).
  await import("../device-host/DevicePickerPage.js");
  await import("../device-host/DevicePage.js");
  await import("./DevLayoutPage.js");
  await preloadCatalogues();
}, ROUTE_PRELOAD_TIMEOUT_MS);

beforeEach(() => {
  visit("/");
});

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
});

describe("the theme of the device routes (MP-20)", () => {
  it("MP-20 the participant's picker follows a light viewer", async () => {
    visit("/d/AB3K9Q");
    render(() => <App services={viewerServices(true)} />);
    await screen.findByRole("heading", { level: 1, name: "Choose a device" });
    expect(pageTheme()).toBe("light");
  });

  it("MP-20 the participant's picker follows a stored dark choice over a light system", async () => {
    visit("/d/AB3K9Q");
    render(() => <App services={viewerServices(true, "dark")} />);
    await screen.findByRole("heading", { level: 1, name: "Choose a device" });
    expect(pageTheme()).toBe("dark");
  });

  it("MP-20 the toggle in the header of the picker changes the theme", async () => {
    visit("/d/AB3K9Q");
    render(() => <App services={viewerServices(true)} />);
    fireEvent.click(await screen.findByRole("button", { name: "Switch to dark mode" }));
    expect(pageTheme()).toBe("dark");
    expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeTruthy();
  });

  it("MP-20 the device page stays dark for a light viewer", async () => {
    visit("/d/AB3K9Q/monitor-l15");
    render(() => <App services={viewerServices(true)} />);
    await routeLoaded();
    expect(pageTheme()).toBe("dark");
  });

  it("MP-20 opening a device from a light picker shows the device page dark at once", async () => {
    visit("/d/AB3K9Q");
    render(() => <App services={viewerServices(true)} />);
    const link = await screen.findByRole("link", { name: "OpenResus" });
    expect(pageTheme()).toBe("light");
    fireEvent.click(link);
    await waitFor(() => {
      expect(window.location.pathname).toBe("/d/AB3K9Q/monitor-l15");
    });
    expect(pageTheme()).toBe("dark");
    await routeLoaded();
    expect(pageTheme()).toBe("dark");
  });

  it("MP-20 the layout route stays dark for a light viewer", async () => {
    visit("/dev/layout/monitor-l15");
    render(() => <App services={viewerServices(true)} />);
    await screen.findByTestId("fixed-stage");
    expect(pageTheme()).toBe("dark");
  });
});

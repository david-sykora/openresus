import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Catalogue } from "@openresus/i18n";
import { entryCatalogues, loadCatalogue } from "@openresus/i18n/entry";

import { App } from "./App.js";
import { createTestServices } from "./device-host/services.test-support.js";
import { ROUTE_PRELOAD_TIMEOUT_MS, preloadCatalogues } from "./routes/route.test-support.js";

import type { CatalogueSource } from "./i18n/catalogue-store.js";

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

beforeAll(async () => {
  // Lazy routes import their modules when opened; Vite transforms them on first use (LB-01).
  await import("./routes/DevLayoutPage.js");
  await import("./routes/DevUiPage.js");
  await import("./services/browser-services.js");
  await preloadCatalogues();
}, ROUTE_PRELOAD_TIMEOUT_MS);

beforeEach(() => {
  visit("/");
  window.localStorage.removeItem("openresus.locale");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.documentElement.lang = "";
});

describe("App routes", () => {
  it("renders the app name and the landing hero at /", async () => {
    render(() => <App />);
    expect(await screen.findByText("OpenResus", { selector: "header span" })).toBeTruthy();
    expect(
      screen.getByRole("heading", {
        name: "Acute care training on any screen",
      }),
    ).toBeTruthy();
  });

  it("renders the developer layout page at /dev/layout/:deviceId", async () => {
    visit("/dev/layout/monitor-l15");
    render(() => <App />);
    expect(await screen.findByRole("heading", { name: "Layout check: monitor-l15" })).toBeTruthy();
    expect(screen.getByTestId("fixed-stage")).toBeTruthy();
  });

  it("does not render the home page on the developer route", async () => {
    visit("/dev/layout/monitor-l15");
    render(() => <App />);
    await screen.findByTestId("fixed-stage");
    expect(screen.queryByText("Resuscitation training simulator")).toBeNull();
  });

  it("CP-01 renders the landing page when the browser blocks the storage of sites", async () => {
    const blocked = (): never => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    vi.spyOn(window, "localStorage", "get").mockImplementation(blocked);
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(blocked);
    render(() => <App />);
    expect(
      await screen.findByRole("heading", { name: "Acute care training on any screen" }),
    ).toBeTruthy();
  });

  it("uses English and sets the page language to en for an unsupported browser language", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["de-DE"]);
    render(() => <App />);
    await screen.findByRole("heading", {
      name: "Acute care training on any screen",
    });
    expect(document.documentElement.lang).toBe("en");
  });

  it("renders the component gallery at /dev/ui and does not link it from home", async () => {
    render(() => <App />);
    expect(await screen.findByText("OpenResus", { selector: "header span" })).toBeTruthy();
    expect(document.querySelector("a[href='/dev/ui']")).toBeNull();
    cleanup();
    visit("/dev/ui");
    render(() => <App />);
    expect(await screen.findByRole("heading", { name: "Component gallery" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
  });

  it("applies a stored language before the browser languages and keeps it", async () => {
    window.localStorage.setItem("openresus.locale", "cs");
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en"]);
    visit("/dev/ui");
    render(() => <App />);
    expect(await screen.findByRole("heading", { name: "Galerie komponent" })).toBeTruthy();
    expect(document.documentElement.lang).toBe("cs");
    const language = screen.getByLabelText("Jazyk");
    fireEvent.change(language, { target: { value: "en" } });
    expect(await screen.findByRole("heading", { name: "Component gallery" })).toBeTruthy();
    expect(window.localStorage.getItem("openresus.locale")).toBe("en");
    cleanup();
    render(() => <App />);
    expect(await screen.findByRole("heading", { name: "Component gallery" })).toBeTruthy();
    expect(document.documentElement.lang).toBe("en");
  });

  it("gives Ukrainian for a uk-UA browser and lets a stored uk win over the browser", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["uk-UA", "en"]);
    render(() => <App />);
    await screen.findByRole("heading", {
      name: "Тренування невідкладних станів на будь-якому екрані",
    });
    expect(document.documentElement.lang).toBe("uk");
    cleanup();
    window.localStorage.setItem("openresus.locale", "uk");
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en"]);
    render(() => <App />);
    await screen.findByRole("heading", {
      name: "Тренування невідкладних станів на будь-якому екрані",
    });
    expect(document.documentElement.lang).toBe("uk");
  });

  it("offers English, Čeština and Українська and applies a choice at once", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en"]);
    visit("/dev/ui");
    render(() => <App />);
    await screen.findByRole("heading", { name: "Component gallery" });
    const language = screen.getByLabelText("Language");
    const options = [...language.querySelectorAll("option")].map((option) => option.textContent);
    expect(options).toEqual(["English", "Čeština", "Українська"]);
    fireEvent.change(language, { target: { value: "uk" } });
    expect(await screen.findByRole("heading", { name: "Галерея компонентів" })).toBeTruthy();
    expect(document.documentElement.lang).toBe("uk");
    expect(window.localStorage.getItem("openresus.locale")).toBe("uk");
  });

  it("uses the catalogue of the browser language", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["cs-CZ", "en"]);
    render(() => <App />);
    expect(
      await screen.findByRole("heading", {
        name: "Trénink akutních stavů na jakékoli obrazovce",
      }),
    ).toBeTruthy();
    expect(document.documentElement.lang).toBe("cs");
  });

  it("LB-03 loads no complete catalogue on the landing page, also when the language changes", async () => {
    const load = vi.fn(loadCatalogue);
    const { services } = createTestServices();
    render(() => <App services={services} catalogues={{ entry: entryCatalogues, load }} />);
    fireEvent.change(await screen.findByLabelText("Language"), { target: { value: "cs" } });
    expect(
      await screen.findByRole("heading", { name: "Trénink akutních stavů na jakékoli obrazovce" }),
    ).toBeTruthy();
    expect(load).not.toHaveBeenCalled();
  });

  it("LB-03 keeps the language when the complete catalogue of the new one cannot be loaded on a route", async () => {
    visit("/dev/ui");
    const source: CatalogueSource = {
      entry: entryCatalogues,
      load: (locale) =>
        locale === "cs" ? Promise.reject(new Error("offline")) : loadCatalogue(locale),
    };
    render(() => <App catalogues={source} />);
    const language = await screen.findByLabelText("Language");
    fireEvent.change(language, { target: { value: "cs" } });
    await vi.waitFor(() => {
      expect(language instanceof HTMLSelectElement && language.value).toBe("en");
    });
    expect(screen.getByRole("heading", { name: "Component gallery" })).toBeTruthy();
    expect(window.localStorage.getItem("openresus.locale")).toBeNull();
    expect(document.documentElement.lang).toBe("en");
  });

  it("keeps the last choice when an earlier choice finishes loading later", async () => {
    visit("/dev/ui");
    let releaseCs: () => void = () => undefined;
    const slowCs = new Promise<Catalogue>((resolve) => {
      releaseCs = (): void => {
        resolve(loadCatalogue("cs"));
      };
    });
    const source: CatalogueSource = {
      entry: entryCatalogues,
      load: (locale) => (locale === "cs" ? slowCs : loadCatalogue(locale)),
    };
    render(() => <App catalogues={source} />);
    const language = await screen.findByLabelText("Language");
    fireEvent.change(language, { target: { value: "cs" } });
    fireEvent.change(language, { target: { value: "en" } });
    await vi.waitFor(() => {
      expect(window.localStorage.getItem("openresus.locale")).toBe("en");
    });
    releaseCs();
    await slowCs;
    for (let step = 0; step < 20; step += 1) {
      await Promise.resolve();
    }
    expect(window.localStorage.getItem("openresus.locale")).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByRole("heading", { name: "Component gallery" })).toBeTruthy();
  });
});

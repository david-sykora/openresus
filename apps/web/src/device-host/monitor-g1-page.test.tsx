import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { App } from "../App.js";
import { deviceRegistry } from "../devices/registry.js";
import { createTestServices } from "./services.test-support.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ALL_MODELS = {
  status: 200,
  body: {
    allowedDevices: ["monitor-l15", "monitor-c3", "monitor-b8", "monitor-d3", "monitor-g1"],
    status: "running",
    lockedDevices: [],
  },
} as const;

/** The screen of a MonitorG1 for a browser whose languages are `languages`. */
async function openMonitorG1(languages: readonly string[]): Promise<HTMLElement> {
  vi.spyOn(navigator, "languages", "get").mockReturnValue([...languages]);
  window.history.pushState({}, "", "/d/AB3K9Q/monitor-g1");
  const { services } = createTestServices({ devices: deviceRegistry, http: ALL_MODELS });
  render(() => <App services={services} />);
  return screen.findByTestId("monitor-g1");
}

describe("the screen language of a model without a language field (OQ-2601)", () => {
  it.each([
    ["en", ["en-US"], "Measure BP", "Defibrillation"],
    ["cs", ["cs-CZ"], "Změřit tlak", "Defibrilace"],
    ["uk", ["uk-UA"], "Виміряти тиск", "Дефібриляція"],
  ] as const)(
    "OQ-2601 G1-SET-001 G1-SCR-030 MonitorG1 draws its screen in the language of the participant's UI: %s",
    async (locale, languages, measure, defibrillation) => {
      const view = await openMonitorG1(languages);
      const t = createTranslator({ locale, catalogues }).t;
      expect(t("device.monitorG1.nibp.start")).toBe(measure);
      expect(t("device.monitorG1.defi.title")).toBe(defibrillation);
      expect(view.textContent).toContain(measure);
      expect(view.textContent).toContain(defibrillation);
    },
  );

  it("OQ-2601 a language the app has no catalogue for gives the English screen", async () => {
    const view = await openMonitorG1(["de-DE"]);
    expect(view.textContent).toContain("Measure BP");
  });
});

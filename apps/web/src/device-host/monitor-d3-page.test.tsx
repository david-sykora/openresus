import { cleanup, fireEvent, render, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { App } from "../App.js";
import { deviceRegistry } from "../devices/registry.js";
import { createTestServices } from "./services.test-support.js";

beforeEach(() => {
  // jsdom does not implement pointer capture; the hotspot calls it on a press, so this boundary stub does nothing.
  HTMLElement.prototype.setPointerCapture = (): void => undefined;
});

afterEach(cleanup);

const ALL_MODELS = {
  status: 200,
  body: {
    allowedDevices: ["monitor-l15", "monitor-c3", "monitor-b8", "monitor-d3", "monitor-g1"],
    status: "running",
    lockedDevices: [],
  },
} as const;

/** The 20 controls of D3-CTL-014 by the element ID of their hotspot, in the order of the specification. */
const CONTROL_IDS = [
  "lead",
  "gain",
  "nibp",
  "alarmPause",
  "event",
  "menu",
  "navKnob",
  "modeKnob",
  "modeKnobManual",
  "modeKnobMonitor",
  "modeKnobOff",
  "modeKnobPacer",
  "modeKnobAed",
  "energyDown",
  "energyUp",
  "charge",
  "shock",
  "soft1",
  "soft2",
  "soft3",
];

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

describe("MonitorD3 in the device host", () => {
  it("MP-08 lists the five models in the device picker in the order of the registry", async () => {
    visit("/d/AB3K9Q");
    const { services } = createTestServices({ devices: deviceRegistry, http: ALL_MODELS });
    render(() => <App services={services} />);
    const links = await screen.findAllByRole("link");
    expect(
      links.map((link) => [link.querySelector("[id]")?.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["MonitorL15", "/d/AB3K9Q/monitor-l15"],
      ["MonitorC3", "/d/AB3K9Q/monitor-c3"],
      ["MonitorB8", "/d/AB3K9Q/monitor-b8"],
      ["MonitorD3", "/d/AB3K9Q/monitor-d3"],
      ["MonitorG1", "/d/AB3K9Q/monitor-g1"],
    ]);
  });

  it("D3-CTL-013 D3-CTL-014 shows the device art of MonitorD3 with its 20 control hotspots, none for an indicator, and a black 800 x 480 screen on /d/<code>/monitor-d3", async () => {
    visit("/d/AB3K9Q/monitor-d3");
    const { services } = createTestServices({ devices: deviceRegistry, http: ALL_MODELS });
    render(() => <App services={services} />);
    const view = await screen.findByTestId("monitor-d3");
    expect(view.closest("[data-testid='fixed-stage']")).not.toBeNull();
    expect(within(view).getByAltText("Front face of MonitorD3").getAttribute("src")).toMatch(
      /svg/u,
    );
    const buttons = within(view).getAllByRole("button");
    expect(buttons.map((button) => button.getAttribute("data-element-id"))).toEqual(CONTROL_IDS);
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toContain(
      "Mode Select knob",
    );
    for (const indicator of ["alarmLamp", "ledAc", "ledBattery", "ledService", "ledOk"]) {
      expect(view.querySelector(`[data-element-id="${indicator}"]`)).toBeNull();
    }
    const subStage = within(view).getByTestId("sub-stage");
    expect(subStage.style.width).toBe("800px");
    expect(subStage.style.height).toBe("480px");
    const screenElement = screen.getByTestId("monitor-d3-screen");
    expect(screenElement.style.backgroundColor).toBe("rgb(0, 0, 0)");
    expect(screenElement.getAttribute("data-powered")).toBe("false");
  });

  it("D3-PWR-001 leaves the screen dark when a key is used while the device is off", async () => {
    visit("/d/AB3K9Q/monitor-d3");
    const { services } = createTestServices({ devices: deviceRegistry, http: ALL_MODELS });
    render(() => <App services={services} />);
    const view = await screen.findByTestId("monitor-d3");
    const charge = within(view).getByRole("button", { name: "Charge" });
    fireEvent.pointerDown(charge, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(charge, { pointerId: 1, button: 0 });
    expect(screen.getByTestId("monitor-d3-screen").getAttribute("data-powered")).toBe("false");
  });

  it("D3-SND-023 shows the sound hint beside the device and outside the simulated display, and unlocks audio on the first click", async () => {
    visit("/d/AB3K9Q/monitor-d3");
    const { services, audios } = createTestServices({
      devices: deviceRegistry,
      http: ALL_MODELS,
    });
    render(() => <App services={services} />);
    await screen.findByTestId("monitor-d3");
    const hint = createTranslator({ locale: "en", catalogues }).t("common.deviceHost.audioHint");
    const hintElement = screen.getByText(hint);
    expect(hintElement.closest("[data-testid='fixed-stage']")).toBeNull();
    expect(hintElement.closest("[data-testid='monitor-d3-screen']")).toBeNull();
    expect(screen.getByTestId("monitor-d3-screen").textContent).not.toContain(hint);
    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(audios[0]?.isUnlocked).toBe(true);
    });
    expect(screen.queryByText(hint)).toBeNull();
  });
});

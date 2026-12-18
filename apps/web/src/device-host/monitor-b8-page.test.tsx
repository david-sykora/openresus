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
    allowedDevices: ["monitor-l15", "monitor-c3", "monitor-b8"],
    status: "running",
    lockedDevices: [],
  },
} as const;

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

describe("MonitorB8 in the device host", () => {
  it("MP-08 lists the three models in the device picker in the order of the registry", async () => {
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
    ]);
  });

  it("B8-CTL-007 shows the device art of MonitorB8 with its two hotspots, the button and the knob, and a dark 1280 x 1024 screen on /d/<code>/monitor-b8", async () => {
    visit("/d/AB3K9Q/monitor-b8");
    const { services } = createTestServices({ devices: deviceRegistry, http: ALL_MODELS });
    render(() => <App services={services} />);
    const view = await screen.findByTestId("monitor-b8");
    expect(view.closest("[data-testid='fixed-stage']")).not.toBeNull();
    expect(within(view).getByAltText("Display unit of MonitorB8").getAttribute("src")).toMatch(
      /svg/u,
    );
    expect(
      within(view)
        .getAllByRole("button")
        .map((button) => button.getAttribute("data-element-id")),
    ).toEqual(["power_button", "knob"]);
    const subStage = within(view).getByTestId("sub-stage");
    expect(subStage.style.width).toBe("1280px");
    expect(subStage.style.height).toBe("1024px");
    const screenElement = screen.getByTestId("monitor-b8-screen");
    expect(screenElement.style.backgroundColor).toBe("rgb(0, 0, 0)");
    expect(screenElement.getAttribute("data-powered")).toBe("false");
  });

  it("reports the status of the device and switches it with the on/standby button", async () => {
    visit("/d/AB3K9Q/monitor-b8");
    const { services } = createTestServices({ devices: deviceRegistry, http: ALL_MODELS });
    render(() => <App services={services} />);
    const view = await screen.findByTestId("monitor-b8");
    const button = within(view).getByRole("button", { name: "On/standby button" });
    fireEvent.pointerDown(button, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(button, { pointerId: 1, button: 0 });
    expect(screen.getByTestId("monitor-b8-screen").getAttribute("data-powered")).toBe("true");
  });

  it("B8-SND-023 shows the sound hint beside the device and outside the simulated display, and unlocks audio on the first click", async () => {
    visit("/d/AB3K9Q/monitor-b8");
    const { services, audios } = createTestServices({
      devices: deviceRegistry,
      http: ALL_MODELS,
    });
    render(() => <App services={services} />);
    await screen.findByTestId("monitor-b8");
    const hint = createTranslator({ locale: "en", catalogues }).t("common.deviceHost.audioHint");
    const hintElement = screen.getByText(hint);
    expect(hintElement.closest("[data-testid='fixed-stage']")).toBeNull();
    expect(hintElement.closest("[data-testid='monitor-b8-screen']")).toBeNull();
    expect(screen.getByTestId("monitor-b8-screen").textContent).not.toContain(hint);
    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(audios[0]?.isUnlocked).toBe(true);
    });
    expect(screen.queryByText(hint)).toBeNull();
  });
});

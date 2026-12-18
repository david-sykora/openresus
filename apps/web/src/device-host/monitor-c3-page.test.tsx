import { cleanup, render, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { App } from "../App.js";
import { deviceRegistry } from "../devices/registry.js";
import { createTestServices } from "./services.test-support.js";

afterEach(cleanup);

const BOTH_MODELS = {
  status: 200,
  body: {
    allowedDevices: ["monitor-l15", "monitor-c3"],
    status: "running",
    lockedDevices: [],
  },
} as const;

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

describe("MonitorC3 in the device host", () => {
  it("lists both models of the registry in the device picker", async () => {
    visit("/d/AB3K9Q");
    const { services } = createTestServices({ devices: deviceRegistry, http: BOTH_MODELS });
    render(() => <App services={services} />);
    const links = await screen.findAllByRole("link");
    expect(
      links.map((link) => [link.querySelector("[id]")?.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["MonitorL15", "/d/AB3K9Q/monitor-l15"],
      ["MonitorC3", "/d/AB3K9Q/monitor-c3"],
    ]);
  });

  it("shows the device art of MonitorC3 with every hotspot on /d/<code>/monitor-c3", async () => {
    visit("/d/AB3K9Q/monitor-c3");
    const { services } = createTestServices({ devices: deviceRegistry, http: BOTH_MODELS });
    render(() => <App services={services} />);
    const view = await screen.findByTestId("monitor-c3");
    expect(view.closest("[data-testid='fixed-stage']")).not.toBeNull();
    expect(within(view).getByAltText("Front panel of MonitorC3").getAttribute("src")).toMatch(
      /device-front.*\.svg$/u,
    );
    expect(within(view).getAllByRole("button")).toHaveLength(21);
    expect(within(view).getByRole("button", { name: "Shock" })).toBeTruthy();
    expect(within(view).getByRole("button", { name: "Jog dial" })).toBeTruthy();
    const screenElement = screen.getByTestId("monitor-c3-screen");
    expect(screenElement.style.backgroundColor).toBe("rgb(0, 0, 0)");
    expect(screenElement.getAttribute("data-screen")).toBe("dark");
  });
});

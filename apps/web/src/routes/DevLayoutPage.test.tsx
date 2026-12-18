import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { devLayoutEntries } from "../devices/registry.js";

const DISPLAY_AREA_ID = "display_area";

const monitor = devLayoutEntries.find((entry) => entry.id === "monitor-l15");
if (monitor === undefined) {
  throw new Error("The registry has no monitor-l15 entry");
}
const elements = Object.values(monitor.layout.elements);
const hotspotElements = elements.filter((element) => element.id !== DISPLAY_AREA_ID);

function openDevPage(deviceId: string): void {
  window.history.pushState({}, "", `/dev/layout/${deviceId}`);
  render(() => <App />);
}

async function renderDevPage(): Promise<void> {
  openDevPage("monitor-l15");
  await screen.findByTestId("fixed-stage");
}

function powerButton(): HTMLElement {
  return screen.getByRole("button", { name: "Hotspot power_button_outline" });
}

beforeEach(() => {
  // jsdom does not implement pointer capture; this is a boundary stub.
  HTMLElement.prototype.setPointerCapture = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("DevLayoutPage", () => {
  it("shows the device image at layout.image inside the stage", async () => {
    await renderDevPage();
    const image = screen.getByRole("img", { name: "Front image of monitor-l15" });
    expect(screen.getByTestId("fixed-stage").contains(image)).toBe(true);
    expect(image.getAttribute("src")).toBe(monitor.imageUrl);
    const { x, y, width, height } = monitor.layout.image;
    expect([image.style.left, image.style.top, image.style.width, image.style.height]).toEqual([
      `${String(x)}px`,
      `${String(y)}px`,
      `${String(width)}px`,
      `${String(height)}px`,
    ]);
  });

  it("shows every generated hotspot except display_area as a button", async () => {
    await renderDevPage();
    const ids = screen
      .getAllByRole("button")
      .map((button) => button.getAttribute("data-element-id"));
    expect(ids).toHaveLength(hotspotElements.length);
    expect(new Set(ids)).toEqual(new Set(hotspotElements.map((element) => element.id)));
  });

  it("positions every hotspot from its layout element", async () => {
    await renderDevPage();
    for (const button of screen.getAllByRole("button")) {
      const element = hotspotElements.find(
        (candidate) => candidate.id === button.getAttribute("data-element-id"),
      );
      expect([
        button.style.left,
        button.style.top,
        button.style.width,
        button.style.height,
      ]).toEqual([
        `${String(element?.x)}px`,
        `${String(element?.y)}px`,
        `${String(element?.width)}px`,
        `${String(element?.height)}px`,
      ]);
    }
  });

  it("draws every hotspot with its ID in debug mode", async () => {
    await renderDevPage();
    expect(screen.getByText("power_button_outline")).toBeTruthy();
    expect(
      screen.getAllByRole("button").every((button) => button.dataset["debug"] === "true"),
    ).toBe(true);
  });

  it("shows display_area as a 640 by 480 sub-stage with the test pattern", async () => {
    await renderDevPage();
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.width).toBe("640px");
    expect(subStage.style.height).toBe("480px");
    expect(subStage.contains(screen.getByRole("img", { name: "Display area test pattern" }))).toBe(
      true,
    );
    const area = monitor.layout.elements["display_area"];
    const scale = Math.min((area?.width ?? 0) / 640, (area?.height ?? 0) / 480);
    expect(subStage.style.transform).toBe(`scale(${String(scale)})`);
  });

  it("B8-CTL-012 shows display_area of MonitorB8 as a 1280 by 1024 sub-stage without letterbox and every other element outlined", async () => {
    openDevPage("monitor-b8");
    await screen.findByTestId("fixed-stage");
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.width).toBe("1280px");
    expect(subStage.style.height).toBe("1024px");
    expect(subStage.contains(screen.getByRole("img", { name: "Display area test pattern" }))).toBe(
      true,
    );
    const b8 = devLayoutEntries.find((entry) => entry.id === "monitor-b8");
    const area = b8?.layout.elements["display_area"];
    const scale = Math.min((area?.width ?? 0) / 1280, (area?.height ?? 0) / 1024);
    expect(subStage.style.transform).toBe(`scale(${String(scale)})`);
    expect((area?.width ?? 0) / 1280).toBeCloseTo((area?.height ?? 0) / 1024, 3);
    const hotspots = screen.getAllByRole("button");
    expect(hotspots).toHaveLength(6);
    expect(hotspots.every((button) => button.dataset["debug"] === "true")).toBe(true);
  });

  it("D3-CTL-012 shows screen of MonitorD3 as an 800 by 480 sub-stage without letterbox and every other element outlined", async () => {
    openDevPage("monitor-d3");
    await screen.findByTestId("fixed-stage");
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.width).toBe("800px");
    expect(subStage.style.height).toBe("480px");
    expect(subStage.contains(screen.getByRole("img", { name: "Display area test pattern" }))).toBe(
      true,
    );
    const d3 = devLayoutEntries.find((entry) => entry.id === "monitor-d3");
    const area = d3?.layout.elements["screen"];
    // One scale per axis (D3-SCR-003): the surface covers the element without a letterbox.
    const scaleX = (area?.width ?? 0) / 800;
    const scaleY = (area?.height ?? 0) / 480;
    expect(subStage.style.transform).toBe(`scale(${String(scaleX)}, ${String(scaleY)})`);
    expect(scaleX / scaleY).toBeCloseTo(1.0583, 3);
    const hotspots = screen.getAllByRole("button");
    expect(hotspots).toHaveLength(25);
    expect(hotspots.every((button) => button.dataset["debug"] === "true")).toBe(true);
    expect(screen.getByText("modeKnobPacer")).toBeTruthy();
  });

  it("shows no event before a hotspot is used", async () => {
    await renderDevPage();
    expect(screen.getByText("No event yet")).toBeTruthy();
  });

  it("shows the last hotspot event in an overlay outside the stage", async () => {
    await renderDevPage();
    fireEvent.pointerDown(powerButton(), { pointerId: 1, button: 0 });
    const down = screen.getByText("Last event: power_button_outline down");
    expect(down).toBeTruthy();
    expect(screen.getByTestId("fixed-stage").contains(down)).toBe(false);

    fireEvent.pointerUp(powerButton(), { pointerId: 1, button: 0 });
    expect(screen.getByText("Last event: power_button_outline up")).toBeTruthy();

    fireEvent.click(powerButton(), { detail: 1 });
    expect(screen.getByText("Last event: power_button_outline click")).toBeTruthy();
  });

  it("shows the event of the most recently used hotspot", async () => {
    await renderDevPage();
    fireEvent.keyDown(powerButton(), { key: "Enter" });
    fireEvent.keyDown(screen.getByRole("button", { name: "Hotspot shock_button_outline" }), {
      key: "Enter",
    });
    expect(screen.getByText("Last event: shock_button_outline down")).toBeTruthy();
  });

  it("shows a message for an unknown device and no stage", async () => {
    openDevPage("nope");
    expect(await screen.findByText("Unknown device: nope")).toBeTruthy();
    expect(screen.queryByTestId("fixed-stage")).toBeNull();
  });

  it("shows its texts in Czech when the browser language is Czech", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["cs"]);
    await renderDevPage();
    expect(screen.getByRole("heading", { name: "Kontrola rozložení: monitor-l15" })).toBeTruthy();
    expect(screen.getByText("Zatím žádná událost")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Zkušební obrazec oblasti displeje" })).toBeTruthy();
  });
});

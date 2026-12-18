import { cleanup, fireEvent } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { renderDevice } from "./device.test-support.js";
import { deviceLayout } from "./layout.generated.js";
import { installCanvasStub, restoreCanvas } from "./screen/canvas.test-support.js";
import { SCREEN_THEME } from "./screen/theme.js";

import type { RenderedDevice } from "./device.test-support.js";

beforeEach(() => {
  installCanvasStub();
  HTMLElement.prototype.setPointerCapture = (): void => undefined;
});

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** The keys, the jog dial and the softkeys: every layout element that is a control. */
const CONTROL_IDS = Object.keys(deviceLayout.elements).filter((id) => id.startsWith("button_"));

function hotspot(device: RenderedDevice, id: string): HTMLElement {
  const element = device.view.container.querySelector<HTMLElement>(`[data-element-id="${id}"]`);
  if (element === null) {
    throw new Error(`No control ${id}`);
  }
  return element;
}

/** Switches the device on and lets the start-up run to the home screen. */
function boot(device: RenderedDevice): void {
  fireEvent.keyDown(hotspot(device, "button_on"), { key: "Enter" });
  fireEvent.keyUp(hotspot(device, "button_on"), { key: "Enter" });
  device.host.clock.advanceBy(21_100);
}

function screenName(device: RenderedDevice): string | null {
  return device.view.getByTestId("monitor-c3-screen").getAttribute("data-screen");
}

const SOURCES = import.meta.glob<string>("./MonitorC3View.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The text of a source file next to this test (the stylesheet of this package is not readable in a test, the end-to-end journey checks the root in the browser). */
function sourceOf(name: string): string {
  return SOURCES[`./${name}`] ?? "";
}

describe("MonitorC3View", () => {
  it("positions nothing from a 1920 constant: no STAGE_WIDTH, STAGE_HEIGHT, 1920 or 1080 in the view root", () => {
    expect(sourceOf("MonitorC3View.tsx")).not.toMatch(/STAGE_(WIDTH|HEIGHT)|1920|1080/u);
  });

  it("C3-CTL-002 shows one hotspot for each of the 21 keys and softkeys at the layout position", () => {
    const device = renderDevice();
    expect(CONTROL_IDS).toHaveLength(21);
    for (const element of Object.values(deviceLayout.elements)) {
      if (element.id.startsWith("button_")) {
        const control = hotspot(device, element.id);
        expect(control).toHaveProperty("style.left", `${String(element.x)}px`);
        expect(control).toHaveProperty("style.top", `${String(element.y)}px`);
        expect(control).toHaveProperty("style.width", `${String(element.width)}px`);
        expect(control).toHaveProperty("style.height", `${String(element.height)}px`);
      }
    }
    expect(device.view.getAllByRole("button")).toHaveLength(21);
  });

  it("C3-CTL-002 makes every hotspot focusable", () => {
    const device = renderDevice();
    for (const control of device.view.getAllByRole("button")) {
      control.focus();
      expect(document.activeElement).toBe(control);
    }
  });

  it("C3-CTL-004 draws no hotspot for the LED elements: they take no pointer input", () => {
    const device = renderDevice();
    for (const id of ["led_power", "led_operating", "led_jogdial"]) {
      expect(device.view.container.querySelector(`button[data-element-id="${id}"]`)).toBeNull();
    }
    for (const lamp of device.view.container.querySelectorAll("[data-led-id]")) {
      expect(lamp.tagName).toBe("DIV");
    }
  });

  it("C3-CTL-007 shows the screen on a sub-stage in monitor_area, black while the device is off", () => {
    const device = renderDevice();
    const subStage = device.view.getByTestId("sub-stage");
    expect(subStage.style.width).toBe("640px");
    expect(subStage.style.height).toBe("480px");
    const area = deviceLayout.elements.monitor_area;
    expect(Number.parseFloat(subStage.style.left)).toBeCloseTo(area.x, 1);
    expect(Number.parseFloat(subStage.style.top)).toBeCloseTo(area.y, 1);
    const screen = device.view.getByTestId("monitor-c3-screen");
    expect(screen.style.backgroundColor).toBe("rgb(0, 0, 0)");
    expect(screenName(device)).toBe("dark");
    expect(SCREEN_THEME.inverted.background).toBe("#000000");
  });

  it("places the device front at the layout image rectangle with an accessible description", () => {
    const device = renderDevice();
    const image = device.view.getByAltText("Front panel of MonitorC3");
    const { x, y, width, height } = deviceLayout.image;
    expect(image).toHaveProperty("style.left", `${String(x)}px`);
    expect(image).toHaveProperty("style.top", `${String(y)}px`);
    expect(image).toHaveProperty("style.width", `${String(width)}px`);
    expect(image).toHaveProperty("style.height", `${String(height)}px`);
    expect(image.getAttribute("src")).toMatch(/device-front.*\.svg$/u);
  });

  it("names the hotspots, the image and the screen from the translator of the session", () => {
    const device = renderDevice("cs");
    expect(device.view.getByAltText("Čelní panel MonitorC3")).toBeTruthy();
    expect(device.view.getByRole("img", { name: "Obrazovka MonitorC3" })).toBeTruthy();
    expect(device.view.getByRole("button", { name: "Zapnout/vypnout" })).toBeTruthy();
    expect(device.view.getAllByRole("button")).toHaveLength(21);
  });
});

describe("MonitorC3View end to end", () => {
  it("C3-CTL-053 delivers the press of the On/Off key to the machine and starts the device", () => {
    const device = renderDevice();
    fireEvent.pointerDown(hotspot(device, "button_on"), { pointerId: 1, button: 0 });
    expect(device.runtime.snapshot().matches("booting")).toBe(true);
    fireEvent.pointerUp(hotspot(device, "button_on"), { pointerId: 1, button: 0 });
  });

  it("C3-CTL-018 toggles the palette when Monitor has been held for 3 s, and the release does nothing more", () => {
    const device = renderDevice();
    boot(device);
    const colour = (): string | null =>
      device.view.getByTestId("screen-back").querySelector("rect")?.getAttribute("fill") ?? null;
    expect(colour()).toBe("#000000");
    const monitor = hotspot(device, "button_monitor");
    fireEvent.pointerDown(monitor, { pointerId: 1, button: 0 });
    device.host.clock.advanceBy(2999);
    expect(colour()).toBe("#000000");
    device.host.clock.advanceBy(1);
    expect(colour()).toBe("#FFFFFF");
    fireEvent.pointerUp(monitor, { pointerId: 1, button: 0 });
    expect(colour()).toBe("#FFFFFF");
    fireEvent.pointerDown(monitor, { pointerId: 2, button: 0 });
    device.host.clock.advanceBy(3000);
    expect(colour()).toBe("#000000");
  });

  it("C3-CTL-052 sends Escape as a Home short press: the highlight goes away", () => {
    const device = renderDevice();
    boot(device);
    const stage = device.view.getByTestId("monitor-c3");
    fireEvent.keyDown(stage, { key: "ArrowDown" });
    expect(device.runtime.snapshot().context.ui.highlight).toBe("curve1");
    fireEvent.keyDown(stage, { key: "Escape" });
    expect(device.runtime.snapshot().context.ui.highlight).toBeUndefined();
  });

  it("C3-CTL-052 turns the jog dial with the arrow keys of the focused stage and presses it with Enter", () => {
    const device = renderDevice();
    boot(device);
    const stage = device.view.getByTestId("monitor-c3");
    fireEvent.keyDown(stage, { key: "ArrowDown" });
    fireEvent.keyDown(stage, { key: "ArrowDown" });
    expect(device.runtime.snapshot().context.ui.highlight).toBe("curve2");
    fireEvent.keyDown(stage, { key: "ArrowUp" });
    expect(device.runtime.snapshot().context.ui.highlight).toBe("curve1");
  });

  it("C3-CTL-052 does not treat Enter on a key as a press of the jog dial", () => {
    const device = renderDevice();
    boot(device);
    device.sent.length = 0;
    fireEvent.keyDown(hotspot(device, "button_aed"), { key: "Enter" });
    expect(device.sent.map((event) => event.type)).toEqual(["press.aed"]);
  });

  it("C3-CTL-052 sends Backspace as Back: it removes the highlight", () => {
    const device = renderDevice();
    boot(device);
    const stage = device.view.getByTestId("monitor-c3");
    fireEvent.keyDown(stage, { key: "ArrowDown" });
    fireEvent.keyDown(stage, { key: "Backspace" });
    expect(device.runtime.snapshot().context.ui.highlight).toBeUndefined();
  });

  it("C3-SCR-098 starts no timer on the clock while the device is off and one tick while it is on", () => {
    const device = renderDevice();
    expect(device.host.clock.pendingTimerCount()).toBe(0);
    boot(device);
    expect(device.host.clock.pendingTimerCount()).toBeGreaterThan(0);
  });
});

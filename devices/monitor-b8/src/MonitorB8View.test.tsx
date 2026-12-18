import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { computeSubStagePlacement } from "@openresus/device-sdk/stage";
import { catalogues, createTranslator } from "@openresus/i18n";

import { createTestHost } from "./host.test-support.js";
import { deviceLayout } from "./layout.generated.js";
import { MonitorB8View } from "./MonitorB8View.js";
import { createMonitorB8Runtime } from "./runtime.js";
import { SCREEN_SURFACE } from "./screen/layout.js";

import type { MonitorB8Runtime } from "./runtime.js";

const i18n = createTranslator({ locale: "en", catalogues });
const runtimes: MonitorB8Runtime[] = [];

beforeEach(() => {
  // jsdom does not implement pointer capture; the hotspot calls it on a press, so this boundary stub does nothing.
  HTMLElement.prototype.setPointerCapture = (): void => undefined;
});

afterEach(() => {
  cleanup();
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

function renderView(): ReturnType<typeof render> {
  const runtime = createMonitorB8Runtime(createTestHost().context);
  runtimes.push(runtime);
  return render(() => <MonitorB8View runtime={runtime} i18n={i18n} />);
}

const SOURCES = import.meta.glob<string>(["./MonitorB8View.module.css", "./MonitorB8View.tsx"], {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The text of a source file next to this test (jsdom applies no CSS modules, so the stylesheet is read as text). */
function sourceOf(name: string): string {
  return SOURCES[`./${name}`] ?? "";
}

describe("MonitorB8View", () => {
  it("B8-CTL-011 fills the stage with its root, which is the art rectangle: position absolute, inset 0, no width, height or 1920 constant", () => {
    const rule = /\.root\s*\{([^}]*)\}/u.exec(sourceOf("MonitorB8View.module.css"))?.[1] ?? "";
    expect(rule).toMatch(/position:\s*absolute/u);
    expect(rule).toMatch(/inset:\s*0\s*;/u);
    expect(rule).not.toMatch(/(^|[^-])(width|height):/u);
    expect(sourceOf("MonitorB8View.module.css")).not.toContain("1920");
    // The focus ring of the stage root would now lie around the art, not at the page edge (ADR 0026).
    expect(sourceOf("MonitorB8View.module.css")).toMatch(/\.root:focus\s*\{\s*outline:\s*none;/u);
    expect(sourceOf("MonitorB8View.tsx")).not.toMatch(/STAGE_(WIDTH|HEIGHT)|1920|1080/u);
  });

  it("B8-CTL-007 shows two hotspots, the on/standby button and the rotary knob, at their layout positions and no other", () => {
    const view = renderView();
    const hotspots = view.getAllByRole("button");
    expect(hotspots).toHaveLength(2);
    expect(hotspots.map((hotspot) => hotspot.getAttribute("data-element-id"))).toEqual([
      "power_button",
      "knob",
    ]);
    for (const [name, element] of [
      ["On/standby button", deviceLayout.elements.power_button],
      ["Rotary knob", deviceLayout.elements.knob],
    ] as const) {
      const hotspot = view.getByRole("button", { name });
      expect(hotspot.getAttribute("data-element-id")).toBe(element.id);
      expect(hotspot).toHaveProperty("style.left", `${String(element.x)}px`);
      expect(hotspot).toHaveProperty("style.top", `${String(element.y)}px`);
      expect(hotspot).toHaveProperty("style.width", `${String(element.width)}px`);
      expect(hotspot).toHaveProperty("style.height", `${String(element.height)}px`);
    }
  });

  it("B8-CTL-013 gives no indicator element a hotspot and lets a press on power_led reach power_button", () => {
    const view = renderView();
    const indicators = ["power_led", "mains_led", "alarm_light_left", "alarm_light_right"] as const;
    for (const id of indicators) {
      expect(view.container.querySelector(`button[data-element-id="${id}"]`), id).toBeNull();
      expect(
        view.container.querySelector(`[data-led-id="${id}"]`)?.getAttribute("aria-hidden"),
        id,
      ).toBe("true");
    }
    const led = deviceLayout.elements.power_led;
    const centre = { x: led.x + led.width / 2, y: led.y + led.height / 2 };
    const covering = view.getAllByRole("button").filter((hotspot) => {
      const left = Number.parseFloat(hotspot.style.left);
      const top = Number.parseFloat(hotspot.style.top);
      const width = Number.parseFloat(hotspot.style.width);
      const height = Number.parseFloat(hotspot.style.height);
      return (
        centre.x >= left && centre.x <= left + width && centre.y >= top && centre.y <= top + height
      );
    });
    expect(covering.map((hotspot) => hotspot.getAttribute("data-element-id"))).toEqual([
      "power_button",
    ]);
    const screen = view.getByTestId("monitor-b8-screen");
    const [pressed] = covering;
    expect(screen.getAttribute("data-powered")).toBe("false");
    if (pressed !== undefined) {
      fireEvent.pointerDown(pressed, { pointerId: 1, button: 0 });
      fireEvent.pointerUp(pressed, { pointerId: 1, button: 0 });
    }
    expect(screen.getAttribute("data-powered")).toBe("true");
  });

  it("B8-CTL-040 B8-PWR-013 switches at the press, the release does nothing more and a press during the start-up has no effect", () => {
    const view = renderView();
    const screen = view.getByTestId("monitor-b8-screen");
    const button = view.getByRole("button", { name: "On/standby button" });
    fireEvent.pointerDown(button, { pointerId: 1, button: 0 });
    expect(screen.getAttribute("data-powered")).toBe("true");
    fireEvent.pointerUp(button, { pointerId: 1, button: 0 });
    expect(screen.getAttribute("data-powered")).toBe("true");
    fireEvent.pointerDown(button, { pointerId: 2, button: 0 });
    fireEvent.pointerUp(button, { pointerId: 2, button: 0 });
    expect(screen.getAttribute("data-power-state")).toBe("starting");
    expect(screen.getAttribute("data-powered")).toBe("true");
  });

  it("B8-SCR-003 places the 1280 x 1024 screen in display_area with one scale and no letterbox", () => {
    const view = renderView();
    const subStage = view.getByTestId("sub-stage");
    const area = deviceLayout.elements.display_area;
    const placement = computeSubStagePlacement(SCREEN_SURFACE, area);
    expect(SCREEN_SURFACE).toEqual({ width: 1280, height: 1024 });
    expect(subStage).toHaveProperty("style.width", "1280px");
    expect(subStage).toHaveProperty("style.height", "1024px");
    expect(Math.abs(placement.x - area.x)).toBeLessThan(0.03);
    expect(Math.abs(placement.y - area.y)).toBeLessThan(0.03);
    expect(placement.scale).toBeCloseTo(0.811301, 5);
    expect(placement.scale * SCREEN_SURFACE.width).toBeCloseTo(area.width, 1);
    expect(placement.scale * SCREEN_SURFACE.height).toBeCloseTo(area.height, 1);
  });

  it("B8-CTL-003 draws the screen black in standby and in the black phase of the start-up", () => {
    const view = renderView();
    const screen = view.getByTestId("monitor-b8-screen");
    expect(screen.style.backgroundColor).toBe("rgb(0, 0, 0)");
    fireEvent.pointerDown(view.getByRole("button", { name: "On/standby button" }), {
      pointerId: 1,
      button: 0,
    });
    expect(screen.getAttribute("data-powered")).toBe("true");
    expect(screen.style.backgroundColor).toBe("rgb(0, 0, 0)");
  });

  it("B8-CTL-001 draws the device front over the whole layout image with its own alternative text", () => {
    const view = renderView();
    const image = view.getByRole("img", { name: "Display unit of MonitorB8" });
    const { x, y, width, height } = deviceLayout.image;
    expect(image).toHaveProperty("style.left", `${String(x)}px`);
    expect(image).toHaveProperty("style.top", `${String(y)}px`);
    expect(image).toHaveProperty("style.width", `${String(width)}px`);
    expect(image).toHaveProperty("style.height", `${String(height)}px`);
  });
});

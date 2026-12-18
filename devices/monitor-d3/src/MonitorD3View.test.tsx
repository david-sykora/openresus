import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { computeSubStagePlacement } from "@openresus/device-sdk/stage";
import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { deviceLayout } from "./layout.generated.js";
import { MonitorD3View } from "./MonitorD3View.js";
import { createMonitorD3Runtime } from "./runtime.js";
import { installCanvasStub, restoreCanvas } from "./screen/canvas.test-support.js";
import { SCREEN_FIT, SCREEN_SURFACE } from "./screen/layout.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorD3Event } from "./machine/index.js";
import type { MonitorD3Runtime } from "./runtime.js";

const i18n = createTranslator({ locale: "en", catalogues });
const runtimes: MonitorD3Runtime[] = [];

/** The 20 accessible names of D3-CTL-014 with the element each names, in the order of the specification. */
const CONTROL_NAMES: readonly (readonly [string, string])[] = [
  ["lead", "Lead Select"],
  ["gain", "Gain"],
  ["nibp", "NIBP"],
  ["alarmPause", "Alarm Pause"],
  ["event", "Event"],
  ["menu", "Menu"],
  ["navKnob", "Navigation knob"],
  ["modeKnob", "Mode Select knob"],
  ["modeKnobManual", "Manual Defib"],
  ["modeKnobMonitor", "Monitor"],
  ["modeKnobOff", "Off"],
  ["modeKnobPacer", "Pacer"],
  ["modeKnobAed", "AED"],
  ["energyDown", "Energy down"],
  ["energyUp", "Energy up"],
  ["charge", "Charge"],
  ["shock", "Shock"],
  ["soft1", "Soft key 1"],
  ["soft2", "Soft key 2"],
  ["soft3", "Soft key 3"],
];

/** The indicator elements that never take pointer input (D3-CTL-013). */
const INDICATORS = ["alarmLamp", "ledAc", "ledBattery", "ledService", "ledOk"] as const;

beforeEach(() => {
  // jsdom does not implement pointer capture; the hotspot calls it on a press, so this boundary stub does nothing.
  HTMLElement.prototype.setPointerCapture = (): void => undefined;
  // jsdom has no 2D context; the sweeps of the main screen draw into a recording stub.
  installCanvasStub();
});

afterEach(() => {
  restoreCanvas();
  cleanup();
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

/** A view with the events the machine received recorded by wrapping `send`. */
interface RenderedView {
  readonly view: ReturnType<typeof render>;
  readonly sent: MonitorD3Event[];
  readonly runtime: MonitorD3Runtime;
  readonly host: TestHost;
}

function renderView(setup: MonitorD3SetupProfile = monitorD3FactoryProfile): RenderedView {
  const host = createTestHost(setup);
  const runtime = createMonitorD3Runtime(host.context, { wallClock: host.wallClock });
  runtimes.push(runtime);
  const sent: MonitorD3Event[] = [];
  const recording: MonitorD3Runtime = {
    ...runtime,
    send: (event) => {
      sent.push(event);
      runtime.send(event);
    },
  };
  const view = render(() => <MonitorD3View runtime={recording} i18n={i18n} />);
  return { view, sent, runtime, host };
}

function pointerDown(element: Element): void {
  fireEvent.pointerDown(element, { pointerId: 1, button: 0 });
}

function pointerUp(element: Element): void {
  fireEvent.pointerUp(element, { pointerId: 1, button: 0 });
}

const SOURCES = import.meta.glob<string>(["./MonitorD3View.module.css", "./MonitorD3View.tsx"], {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The text of a source file next to this test (jsdom applies no CSS modules, so the stylesheet is read as text). */
function sourceOf(name: string): string {
  return SOURCES[`./${name}`] ?? "";
}

describe("MonitorD3View", () => {
  it("D3-CTL-011 fills the stage with its root, which is the art rectangle: position absolute, inset 0, no width, height or 1920 constant", () => {
    const rule = /\.root\s*\{([^}]*)\}/u.exec(sourceOf("MonitorD3View.module.css"))?.[1] ?? "";
    expect(rule).toMatch(/position:\s*absolute/u);
    expect(rule).toMatch(/inset:\s*0\s*;/u);
    expect(rule).not.toMatch(/(^|[^-])(width|height):/u);
    expect(sourceOf("MonitorD3View.module.css")).not.toContain("1920");
    // The focus ring of the stage root would now lie around the art, not at the page edge (ADR 0026).
    expect(sourceOf("MonitorD3View.module.css")).toMatch(/\.root:focus\s*\{\s*outline:\s*none;/u);
    expect(sourceOf("MonitorD3View.tsx")).not.toMatch(/STAGE_(WIDTH|HEIGHT)|1920|1080/u);
  });

  it("D3-CTL-014 shows 20 buttons with the English names of the specification, each over its layout element", () => {
    const { view } = renderView();
    const buttons = view.getAllByRole("button");
    expect(buttons).toHaveLength(20);
    expect(CONTROL_NAMES).toHaveLength(20);
    for (const [id, name] of CONTROL_NAMES) {
      const hotspot = view.getByRole("button", { name });
      const { x, y, width, height } = Object.values(deviceLayout.elements).find(
        (element) => element.id === id,
      ) ?? { x: Number.NaN, y: Number.NaN, width: Number.NaN, height: Number.NaN };
      expect(hotspot.getAttribute("data-element-id"), name).toBe(id);
      expect(hotspot, name).toHaveProperty("style.left", `${String(x)}px`);
      expect(hotspot, name).toHaveProperty("style.top", `${String(y)}px`);
      expect(hotspot, name).toHaveProperty("style.width", `${String(width)}px`);
      expect(hotspot, name).toHaveProperty("style.height", `${String(height)}px`);
    }
    expect(buttons.map((button) => button.getAttribute("data-element-id"))).toEqual(
      CONTROL_NAMES.map(([id]) => id),
    );
  });

  it("D3-CTL-013 gives no indicator element a hotspot", () => {
    const { view } = renderView();
    for (const id of INDICATORS) {
      expect(view.container.querySelector(`[data-element-id="${id}"]`), id).toBeNull();
    }
    expect(view.container.querySelector('[data-element-id="screen"]')).toBeNull();
  });

  it("D3-CTL-013 lets a press on an indicator reach no control", () => {
    const { view } = renderView();
    const hotspots = view.getAllByRole("button");
    for (const id of INDICATORS) {
      const element = Object.values(deviceLayout.elements).find((candidate) => candidate.id === id);
      expect(element, id).toBeDefined();
      const centreX = (element?.x ?? 0) + (element?.width ?? 0) / 2;
      const centreY = (element?.y ?? 0) + (element?.height ?? 0) / 2;
      const covering = hotspots.filter((hotspot) => {
        const left = Number.parseFloat(hotspot.style.left);
        const top = Number.parseFloat(hotspot.style.top);
        const width = Number.parseFloat(hotspot.style.width);
        const height = Number.parseFloat(hotspot.style.height);
        return (
          centreX >= left && centreX <= left + width && centreY >= top && centreY <= top + height
        );
      });
      expect(covering, id).toEqual([]);
    }
  });

  it("D3-CTL-020 sends press at the pointer down and release at the pointer up for a key and for a soft key", () => {
    const { view, sent } = renderView();
    for (const [id, name] of [
      ["charge", "Charge"],
      ["shock", "Shock"],
      ["soft2", "Soft key 2"],
      ["alarmPause", "Alarm Pause"],
    ] as const) {
      const button = view.getByRole("button", { name });
      pointerDown(button);
      expect(sent.at(-1), id).toEqual({ type: `press.${id}` });
      pointerUp(button);
      expect(sent.at(-1), id).toEqual({ type: `release.${id}` });
    }
    expect(sent).toHaveLength(8);
  });

  it("D3-CTL-051 sends navKnob.press for a click on the navigation knob", () => {
    const { view, sent } = renderView();
    fireEvent.click(view.getByRole("button", { name: "Navigation knob" }));
    expect(sent).toEqual([{ type: "navKnob.press" }]);
  });

  it("D3-CTL-060 sends modeKnob.turn with the position of the label that is clicked", () => {
    const { view, sent } = renderView();
    const labels = [
      ["Manual Defib", "manual"],
      ["Monitor", "monitor"],
      ["Off", "off"],
      ["Pacer", "pacer"],
      ["AED", "aed"],
    ] as const;
    for (const [name] of labels) {
      fireEvent.click(view.getByRole("button", { name }));
    }
    expect(sent).toEqual(
      labels.map(([, position]): MonitorD3Event => ({ type: "modeKnob.turn", position })),
    );
  });

  it("D3-CTL-064 sends nothing for a click on the mode knob body", () => {
    const { view, sent } = renderView();
    const body = view.getByRole("button", { name: "Mode Select knob" });
    pointerDown(body);
    pointerUp(body);
    fireEvent.click(body);
    expect(sent).toEqual([]);
  });

  it("D3-CTL-024 the keys, soft keys and navigation knob change nothing on the screen or in the status while the device is off", () => {
    const { view, runtime } = renderView();
    const screen = view.getByTestId("monitor-d3-screen");
    const before = runtime.status();
    for (const button of view.getAllByRole("button")) {
      const id = button.getAttribute("data-element-id") ?? "";
      if (id.startsWith("modeKnob")) {
        continue;
      }
      pointerDown(button);
      pointerUp(button);
      fireEvent.click(button);
    }
    expect(screen.getAttribute("data-powered")).toBe("false");
    expect(runtime.status()).toEqual(before);
  });

  it("D3-SCR-003 D3-CTL-011 places the 800 x 480 screen in screen with one scale per axis and no letterbox", () => {
    const { view } = renderView();
    const subStage = view.getByTestId("sub-stage");
    const area = deviceLayout.elements.screen;
    const placement = computeSubStagePlacement(SCREEN_SURFACE, area, SCREEN_FIT);
    expect(SCREEN_SURFACE).toEqual({ width: 800, height: 480 });
    expect(SCREEN_FIT).toBe("fill");
    expect(subStage).toHaveProperty("style.width", "800px");
    expect(subStage).toHaveProperty("style.height", "480px");
    expect(Number.parseFloat(subStage.style.left)).toBeCloseTo(area.x, 2);
    expect(Number.parseFloat(subStage.style.top)).toBeCloseTo(area.y, 2);
    expect(placement.x).toBe(area.x);
    expect(placement.y).toBe(area.y);
    expect(placement.scaleX).toBeCloseTo(0.88644, 5);
    expect(placement.scaleY).toBeCloseTo(0.83765, 5);
    expect(subStage.style.transform).toBe(
      `scale(${String(placement.scaleX)}, ${String(placement.scaleY)})`,
    );
    expect(placement.scaleX * SCREEN_SURFACE.width).toBeCloseTo(area.width, 1);
    expect(placement.scaleY * SCREEN_SURFACE.height).toBeCloseTo(area.height, 1);
  });

  it("D3-CTL-006 while the device is off the screen is black and empty", () => {
    const { view } = renderView();
    const screen = view.getByTestId("monitor-d3-screen");
    expect(screen.style.backgroundColor).toBe("rgb(0, 0, 0)");
    expect(screen.children).toHaveLength(0);
    expect(screen.getAttribute("data-screen")).toBe("dark");
  });

  it("D3-CTL-001 draws the device front over the whole layout image with its own alternative text", () => {
    const { view } = renderView();
    const image = view.getByRole("img", { name: "Front face of MonitorD3" });
    const { x, y, width, height } = deviceLayout.image;
    expect(image).toHaveProperty("style.left", `${String(x)}px`);
    expect(image).toHaveProperty("style.top", `${String(y)}px`);
    expect(image).toHaveProperty("style.width", `${String(width)}px`);
    expect(image).toHaveProperty("style.height", `${String(height)}px`);
  });

  it("D3-CTL-062 Enter and Space on a focused label hotspot turn the knob to that position", () => {
    const { view, sent } = renderView();
    const pacer = view.getByRole("button", { name: "Pacer" });
    fireEvent.keyDown(pacer, { key: "Enter" });
    fireEvent.keyUp(pacer, { key: "Enter" });
    fireEvent.keyDown(pacer, { key: " " });
    fireEvent.keyUp(pacer, { key: " " });
    expect(sent).toEqual([
      { type: "modeKnob.turn", position: "pacer" },
      { type: "modeKnob.turn", position: "pacer" },
    ]);
  });

  it("D3-CTL-061 D3-CTL-062 the wheel and the arrow keys over the knob body turn it one detent from its position: off, then pacer, then monitor", () => {
    const { view, runtime } = renderView();
    const body = view.getByRole("button", { name: "Mode Select knob" });
    const cap = view.getByTestId("mode-knob-cap");
    fireEvent.wheel(body, { deltaY: 100 });
    expect(cap.getAttribute("data-position")).toBe("pacer");
    expect(runtime.status().powered).toBe(true);
    fireEvent.keyDown(body, { key: "ArrowLeft" });
    expect(cap.getAttribute("data-position")).toBe("off");
    fireEvent.keyDown(body, { key: "ArrowUp" });
    expect(cap.getAttribute("data-position")).toBe("monitor");
    fireEvent.wheel(body, { deltaY: -100 });
    fireEvent.wheel(body, { deltaY: -100 });
    expect(cap.getAttribute("data-position")).toBe("manual");
  });

  it("D3-CTL-006 D3-CTL-067 a click on a position label draws the knob at its angle at once and the device switches on", () => {
    const { view, host } = renderView();
    const cap = view.getByTestId("mode-knob-cap");
    expect(cap.getAttribute("data-angle")).toBe("0");
    fireEvent.click(view.getByRole("button", { name: "AED" }));
    expect(cap.getAttribute("data-angle")).toBe("90");
    expect(view.getByTestId("monitor-d3-screen").getAttribute("data-screen")).toBe("splash");
    host.clock.advanceBy(2000);
    expect(view.getByTestId("monitor-d3-screen").getAttribute("data-screen")).toBe("main");
  });

  it("D3-CTL-006 D3-PWR-060 D3-PWR-061 D3-PWR-063 the lit indicators follow the supply: mains and a full battery light ledAc, ledBattery green and ledOk", () => {
    const { view, host } = renderView();
    const lit = (id: string): string | null =>
      view.container.querySelector(`[data-led-id="${id}"]`)?.getAttribute("data-lit") ?? null;
    expect(["ledAc", "ledBattery", "ledService", "ledOk"].map(lit)).toEqual([
      "false",
      "false",
      "false",
      "false",
    ]);
    host.emit({ type: "setAuxPower", on: true });
    expect(["ledAc", "ledBattery", "ledService", "ledOk"].map(lit)).toEqual([
      "true",
      "true",
      "false",
      "true",
    ]);
  });

  it("D3-CTL-006 D3-PWR-012 D3-ALM-110 the lamp lens is tinted yellow, then red during the lamp test and afterwards shows the alarms: the low ECG Lead Off of the unconnected patient lights it steady yellow", () => {
    const { view, host } = renderView();
    const lamp = (): string | null =>
      view.container.querySelector('[data-led-id="alarmLamp"]')?.getAttribute("data-colour") ??
      null;
    fireEvent.click(view.getByRole("button", { name: "Monitor" }));
    expect(lamp()).toBe("none");
    host.clock.advanceBy(2500);
    expect(lamp()).toBe("yellow");
    host.clock.advanceBy(1000);
    expect(lamp()).toBe("red");
    host.clock.advanceBy(1000);
    expect(lamp()).toBe("yellow");
  });

  it("D3-CTL-007 the front panel is drawn identically with display.highContrast true and false: only the screen surface changes", () => {
    const high: MonitorD3SetupProfile = {
      ...monitorD3FactoryProfile,
      display: { ...monitorD3FactoryProfile.display, highContrast: true },
    };
    const outcomes = [monitorD3FactoryProfile, high].map((setup) => {
      const { view, host } = renderView({
        ...setup,
        simulation: { ...setup.simulation, mains: true },
      });
      fireEvent.click(view.getByRole("button", { name: "Manual Defib" }));
      host.clock.advanceBy(2500);
      const overlay = new XMLSerializer().serializeToString(view.getByTestId("front-overlay"));
      const surface = view.getByTestId("monitor-d3-screen").style.backgroundColor;
      cleanup();
      return { overlay, surface };
    });
    expect(outcomes[0]?.overlay).toBe(outcomes[1]?.overlay);
    expect(outcomes.map((outcome) => outcome.surface)).toEqual([
      "rgb(0, 0, 0)",
      "rgb(255, 255, 255)",
    ]);
  });

  it("D3-PWR-020 D3-PWR-023 the view shows the countdown and then the closing screen after a turn to off", () => {
    const { view, host } = renderView({
      ...monitorD3FactoryProfile,
      simulation: { ...monitorD3FactoryProfile.simulation, mains: true },
    });
    fireEvent.click(view.getByRole("button", { name: "Monitor" }));
    host.clock.advanceBy(4000);
    fireEvent.click(view.getByRole("button", { name: "Off" }));
    expect(view.getByTestId("shutdown-count").textContent).toBe("10 s");
    host.clock.advanceBy(3000);
    expect(view.getByTestId("shutdown-count").textContent).toBe("7 s");
    host.clock.advanceBy(7000);
    expect(view.getByTestId("closing-text").textContent).toBe("Shutting down...");
    host.clock.advanceBy(2500);
    expect(view.getByTestId("monitor-d3-screen").getAttribute("data-screen")).toBe("dark");
  });
});

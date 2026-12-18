import { fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";

import { samplePath } from "../art.test-support.js";
import { FOUR_TARGETS, fixedTargets } from "../input/input.test-support.js";
import { deviceLayout } from "../layout.generated.js";
import { ALARM_LIGHT_OPACITY, SCREEN_THEME } from "../screen/theme.js";
import { cleanupDevices, renderDevice, stubBrowser } from "../view.test-support.js";
import { IndicatorLamp } from "./IndicatorLamp.js";
import { LAMPS } from "./indicators.js";
import {
  ALARM_PROFILES,
  LENS_EXTENT,
  LENS_PATH,
  MAINS_GLYPH_PATHS,
  POWER_SYMBOL_PATHS,
  stagePxPerUnit,
} from "./lamp-shapes.js";

import type { Indicators } from "../machine/index.js";
import type { ClientPoint, RenderedDevice } from "../view.test-support.js";
import type { LampId } from "./indicators.js";

const STYLE_FILES = import.meta.glob<string>("./FrontPanel.module.css", {
  query: "?raw",
  import: "default",
  eager: true,
});
const STYLE_TEXT = Object.values(STYLE_FILES).join("");

/** The indicators with everything dark. */
const DARK: Indicators = {
  power: false,
  mains: false,
  rightLight: undefined,
  leftLight: false,
  lightPercent: 100,
};

beforeEach(stubBrowser);
afterEach(cleanupDevices);

const INSTANT = {
  ...monitorB8FactoryProfile,
  simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant" },
} as const;

const knob = (device: RenderedDevice): HTMLElement =>
  device.view.getByRole("button", { name: "Rotary knob" });
const powerButton = (device: RenderedDevice): HTMLElement =>
  device.view.getByRole("button", { name: "On/standby button" });

/** A full press of the on/standby button: down and up. */
function pressPower(device: RenderedDevice, pointerId: number): void {
  fireEvent.pointerDown(powerButton(device), { pointerId, button: 0 });
  fireEvent.pointerUp(powerButton(device), { pointerId, button: 0 });
}

/** An instant start with the four test targets, switched on. */
function startOn(): RenderedDevice {
  const device = renderDevice({ setup: INSTANT, runtime: { targets: fixedTargets(FOUR_TARGETS) } });
  fireEvent.pointerDown(powerButton(device), { pointerId: 1, button: 0 });
  fireEvent.pointerUp(powerButton(device), { pointerId: 1, button: 0 });
  return device;
}

/** The lamp over an indicator element. */
function lamp(device: RenderedDevice, id: string): HTMLElement {
  const found = device.view.container.querySelector<HTMLElement>(`[data-led-id="${id}"]`);
  expect(found, id).not.toBeNull();
  return found ?? device.view.container;
}

/** The stroke colour of the glyph path inside a lit lamp, undefined while it draws none. */
function glyphStroke(device: RenderedDevice, id: string): string | undefined {
  const glyph = lamp(device, id).querySelector("path[data-part='glyph']");
  return glyph?.getAttribute("stroke") ?? undefined;
}

/** One stop of a glow gradient: its offset, colour and opacity. */
interface GlowStop {
  readonly offset: number;
  readonly colour: string;
  readonly opacity: number;
}

/** The stops of the gradient inside a lamp. */
function stops(root: Element): readonly GlowStop[] {
  return [...root.querySelectorAll("stop")].map((stop) => ({
    offset: Number(stop.getAttribute("offset")),
    colour: stop.getAttribute("stop-color") ?? "",
    opacity: Number(stop.getAttribute("stop-opacity")),
  }));
}

/** A lamp rendered alone over a given state of the indicators. */
function renderLamp(id: LampId, indicators: Partial<Indicators>): HTMLElement {
  const lampOf = LAMPS.find((candidate) => candidate.id === id);
  if (lampOf === undefined) {
    throw new Error(`No lamp ${id}`);
  }
  const view = render(() => (
    <IndicatorLamp lamp={lampOf} indicators={() => ({ ...DARK, ...indicators })} />
  ));
  const root = view.container.querySelector<HTMLElement>(`[data-led-id="${id}"]`);
  if (root === null) {
    throw new Error(`The lamp ${id} was not rendered`);
  }
  return root;
}

/** The client position at an angle (clockwise degrees from the right) around the knob centre. */
function around(device: RenderedDevice, angle: number, distance: number): ClientPoint {
  const element = knob(device);
  const centreX =
    Number.parseFloat(element.style.left) + Number.parseFloat(element.style.width) / 2;
  const centreY =
    Number.parseFloat(element.style.top) + Number.parseFloat(element.style.height) / 2;
  const radians = (angle * Math.PI) / 180;
  return {
    clientX: centreX + distance * Math.cos(radians),
    clientY: centreY + distance * Math.sin(radians),
  };
}

describe("MonitorB8 front panel: controls", () => {
  it("B8-CTL-040 the on/standby button acts at the press; holding it does nothing more and the release does nothing", () => {
    const device = renderDevice();
    fireEvent.pointerDown(powerButton(device), { pointerId: 1, button: 0 });
    expect(device.runtime.snapshot().matches("starting")).toBe(true);
    device.host.clock.advanceBy(5000);
    fireEvent.pointerUp(powerButton(device), { pointerId: 1, button: 0 });
    expect(device.runtime.snapshot().matches("starting")).toBe(true);
    expect(device.host.actions).toHaveLength(1);
  });

  it("B8-CTL-030 the mouse wheel over the knob gives one detent per wheel event, wheel down is clockwise", () => {
    const device = startOn();
    fireEvent.wheel(knob(device), { deltaY: 120 });
    expect(device.runtime.snapshot().context.focus).toBe("a");
    fireEvent.wheel(knob(device), { deltaY: 300 });
    expect(device.runtime.snapshot().context.focus).toBe("b");
    fireEvent.wheel(knob(device), { deltaY: -1 });
    expect(device.runtime.snapshot().context.focus).toBe("a");
  });

  it("B8-CTL-030 a drag around the centre gives one detent per 30 degrees, clockwise +1, each one in order", () => {
    const device = startOn();
    fireEvent.pointerDown(knob(device), { pointerId: 1, button: 0, ...around(device, 0, 40) });
    fireEvent.pointerMove(knob(device), { pointerId: 1, ...around(device, 29, 40) });
    expect(device.runtime.snapshot().context.focus).toBeUndefined();
    fireEvent.pointerMove(knob(device), { pointerId: 1, ...around(device, 30.5, 40) });
    expect(device.runtime.snapshot().context.focus).toBe("a");
    fireEvent.pointerMove(knob(device), { pointerId: 1, ...around(device, 90.5, 40) });
    expect(device.runtime.snapshot().context.focus).toBe("d");
    fireEvent.pointerMove(knob(device), { pointerId: 1, ...around(device, 59.5, 40) });
    expect(device.runtime.snapshot().context.focus).toBe("b");
    fireEvent.pointerUp(knob(device), { pointerId: 1 });
  });

  it("B8-CTL-031 a click or tap on the knob gives knob.press: the function of the focused target runs", () => {
    const device = startOn();
    fireEvent.wheel(knob(device), { deltaY: 1 });
    fireEvent.pointerDown(knob(device), { pointerId: 1, button: 0, ...around(device, 0, 5) });
    fireEvent.pointerUp(knob(device), { pointerId: 1, button: 0, ...around(device, 0, 5) });
    fireEvent.click(knob(device), { detail: 1, ...around(device, 0, 5) });
    expect(device.runtime.snapshot().context.messages.entries).toHaveLength(1);
  });

  it("B8-CTL-032 on the focused stage Arrow Down and Right are +1, Arrow Up and Left -1, Enter and Space a knob press, Escape the Home key event", () => {
    const device = startOn();
    const stage = device.view.getByTestId("monitor-b8");
    fireEvent.keyDown(stage, { key: "ArrowDown" });
    expect(device.runtime.snapshot().context.focus).toBe("a");
    fireEvent.keyDown(stage, { key: "ArrowRight" });
    expect(device.runtime.snapshot().context.focus).toBe("b");
    fireEvent.keyDown(stage, { key: "ArrowLeft" });
    fireEvent.keyDown(stage, { key: "ArrowLeft" });
    expect(device.runtime.snapshot().context.focus).toBe("d");
    fireEvent.keyDown(stage, { key: "ArrowUp" });
    expect(device.runtime.snapshot().context.focus).toBe("b");
    fireEvent.keyDown(stage, { key: "Enter" });
    expect(device.runtime.snapshot().context.messages.entries).toHaveLength(1);
    device.host.clock.advanceBy(3000);
    fireEvent.keyDown(stage, { key: " " });
    expect(device.runtime.snapshot().context.messages.entries).toHaveLength(1);
    fireEvent.keyDown(stage, { key: "Escape" });
    expect(device.runtime.snapshot().context.focus).toBe("b");
  });

  it("B8-CTL-032 a key repeat is ignored and a key that stands for nothing changes nothing", () => {
    const device = startOn();
    const stage = device.view.getByTestId("monitor-b8");
    fireEvent.keyDown(stage, { key: "ArrowDown", repeat: true });
    fireEvent.keyDown(stage, { key: "q" });
    expect(device.runtime.snapshot().context.focus).toBeUndefined();
  });

  it("B8-CTL-032 the focused knob handles the arrows itself: the stage does not turn it a second time", () => {
    const device = startOn();
    fireEvent.keyDown(knob(device), { key: "ArrowDown" });
    expect(device.runtime.snapshot().context.focus).toBe("a");
  });
});

describe("MonitorB8 front panel: indicators", () => {
  it("B8-PWR-031 B8-CTL-051 the mains indicator is lit in standby, in every power state and dark without mains, following the condition at once", () => {
    const device = renderDevice();
    expect(lamp(device, "mains_led").getAttribute("data-lit")).toBe("true");
    expect(glyphStroke(device, "mains_led")).toBe("#A8D936");
    fireEvent.pointerDown(powerButton(device), { pointerId: 1, button: 0 });
    expect(lamp(device, "mains_led").getAttribute("data-lit")).toBe("true");
    device.host.clock.advanceBy(81_000);
    expect(lamp(device, "mains_led").getAttribute("data-lit")).toBe("true");
    device.host.emit({ type: "setAuxPower", on: false });
    expect(lamp(device, "mains_led").getAttribute("data-lit")).toBe("false");
    device.host.emit({ type: "setAuxPower", on: true });
    expect(lamp(device, "mains_led").getAttribute("data-lit")).toBe("true");
  });

  it("B8-PWR-030 B8-CTL-050 the power indicator is lit green from the switch-on press to the switch-off and dark in noPower, standby and powerFail", () => {
    const device = renderDevice({ setup: INSTANT });
    const lit = (): string | null => lamp(device, "power_led").getAttribute("data-lit");
    expect(lit()).toBe("false");
    fireEvent.pointerDown(powerButton(device), { pointerId: 1, button: 0 });
    expect(lit()).toBe("true");
    expect(glyphStroke(device, "power_led")).toBe("#A8D936");
    fireEvent.pointerUp(powerButton(device), { pointerId: 1, button: 0 });
    pressPower(device, 2);
    expect(device.runtime.snapshot().matches({ on: "poweringDown" })).toBe(true);
    expect(lit()).toBe("true");
    pressPower(device, 3);
    expect(lit()).toBe("false");
    pressPower(device, 4);
    expect(lit()).toBe("true");
    device.host.emit({ type: "setAuxPower", on: false });
    expect(lit()).toBe("false");
  });

  it("B8-CTL-050 the power indicator is lit during the black phase and the welcome screen", () => {
    const device = renderDevice();
    fireEvent.pointerDown(powerButton(device), { pointerId: 1, button: 0 });
    expect(lamp(device, "power_led").getAttribute("data-lit")).toBe("true");
    device.host.clock.advanceBy(1000);
    expect(lamp(device, "power_led").getAttribute("data-lit")).toBe("true");
  });

  it("B8-CTL-055 both alarm light parts are unlit in noPower, standby and starting, and in on with no alarm", () => {
    const device = renderDevice();
    const unlit = (): void => {
      expect(lamp(device, "alarm_light_left").getAttribute("data-lit")).toBe("false");
      expect(lamp(device, "alarm_light_right").getAttribute("data-lit")).toBe("false");
    };
    unlit();
    fireEvent.pointerDown(powerButton(device), { pointerId: 1, button: 0 });
    unlit();
    device.host.clock.advanceBy(30_000);
    unlit();
    device.host.clock.advanceBy(51_000);
    expect(device.runtime.snapshot().matches("on")).toBe(true);
    unlit();
  });

  it("B8-CTL-054 B8-CTL-056 OQ-1013 in powerFail the right alarm light part flashes yellow at 70 %, 0.8 s lit from the loss, period 1.6 s, until the alarm ends; the left part stays unlit", () => {
    const device = renderDevice({ setup: INSTANT });
    fireEvent.pointerDown(powerButton(device), { pointerId: 1, button: 0 });
    device.host.emit({ type: "setAuxPower", on: false });
    const right = (): HTMLElement => lamp(device, "alarm_light_right");
    const lit = (): string | null => right().getAttribute("data-lit");
    expect(lit()).toBe("true");
    expect(stops(right()).map((stop) => stop.colour)).toEqual(Array(4).fill("#EFED0D"));
    expect(Math.max(...stops(right()).map((stop) => stop.opacity))).toBe(0.7);
    expect(lamp(device, "alarm_light_left").getAttribute("data-lit")).toBe("false");
    device.host.clock.advanceBy(799);
    expect(lit()).toBe("true");
    device.host.clock.advanceBy(1);
    expect(lit()).toBe("false");
    device.host.clock.advanceBy(800);
    expect(lit()).toBe("true");
    fireEvent.click(knob(device), { detail: 0 });
    expect(lit()).toBe("false");
    device.host.clock.advanceBy(5000);
    expect(lit()).toBe("false");
  });

  it("B8-CTL-054 B8-PWR-043 the alarm light flashes until 120 s after the loss, then stays dark for good", () => {
    const device = renderDevice({ setup: INSTANT });
    fireEvent.pointerDown(powerButton(device), { pointerId: 1, button: 0 });
    device.host.emit({ type: "setAuxPower", on: false });
    device.host.clock.advanceBy(118_400);
    expect(lamp(device, "alarm_light_right").getAttribute("data-lit")).toBe("true");
    device.host.clock.advanceBy(1600);
    expect(lamp(device, "alarm_light_right").getAttribute("data-lit")).toBe("false");
    device.host.clock.advanceBy(10_000);
    expect(lamp(device, "alarm_light_right").getAttribute("data-lit")).toBe("false");
  });

  it("B8-CTL-056 OQ-1013 the lamps follow the state in the same frame, sit over their layout elements, hold no background colour and take no pointer input", () => {
    const device = renderDevice();
    for (const [id, element] of Object.entries({
      power_led: deviceLayout.elements.power_led,
      mains_led: deviceLayout.elements.mains_led,
      alarm_light_left: deviceLayout.elements.alarm_light_left,
      alarm_light_right: deviceLayout.elements.alarm_light_right,
    })) {
      const root = lamp(device, id);
      expect(root.getAttribute("aria-hidden"), id).toBe("true");
      expect(root.style.left, id).toBe(`${String(element.x)}px`);
      expect(root.style.top, id).toBe(`${String(element.y)}px`);
      expect(root.style.width, id).toBe(`${String(element.width)}px`);
      expect(root.style.height, id).toBe(`${String(element.height)}px`);
      expect(root.style.backgroundColor, id).toBe("");
    }
    expect(SCREEN_THEME.indicatorLit).toBe("#A8D936");
    expect(lamp(device, "mains_led").style.left).toBe("170.85px");
    expect(lamp(device, "power_led").style.left).toBe("128.16px");
    expect(STYLE_TEXT).toMatch(/\.lamp \{[^}]*pointer-events: none/u);
    expect(STYLE_TEXT).toMatch(/\.shape \{[^}]*pointer-events: none/u);
    expect(STYLE_TEXT).not.toMatch(/[0-9](%|em|rem|vw|vh)\b/u);
  });
});

describe("MonitorB8 front panel: lit lamps are drawn in art units", () => {
  it("B8-CTL-056 an unlit lamp draws nothing", () => {
    for (const id of ["power_led", "mains_led", "alarm_light_left", "alarm_light_right"] as const) {
      const root = renderLamp(id, {});
      expect(root.getAttribute("data-lit"), id).toBe("false");
      expect(root.querySelector("svg"), id).toBeNull();
    }
  });

  it.each([
    ["power_led", { power: true }, POWER_SYMBOL_PATHS],
    ["mains_led", { mains: true }, MAINS_GLYPH_PATHS],
  ] as const)(
    "B8-CTL-056 a lit %s is the art glyph stroked #A8D936 1.6 units wide over a glow of 3.6 units at opacity 0.3, no disc or bar",
    (id, indicators, paths) => {
      const root = renderLamp(id, indicators);
      expect(root.getAttribute("data-lit")).toBe("true");
      const glyphs = [...root.querySelectorAll("path[data-part='glyph']")];
      const glows = [...root.querySelectorAll("path[data-part='glow']")];
      expect(glyphs.map((path) => path.getAttribute("d"))).toEqual(paths);
      expect(glows.map((path) => path.getAttribute("d"))).toEqual(paths);
      for (const glyph of glyphs) {
        expect(glyph.getAttribute("stroke")).toBe("#A8D936");
        expect(glyph.getAttribute("stroke-width")).toBe("1.6");
        expect(glyph.getAttribute("fill")).toBe("none");
      }
      for (const glow of glows) {
        expect(glow.getAttribute("stroke")).toBe("#A8D936");
        expect(glow.getAttribute("stroke-width")).toBe("3.6");
        expect(glow.getAttribute("stroke-opacity")).toBe("0.3");
      }
      expect(root.querySelectorAll("circle, rect, ellipse")).toHaveLength(0);
      expect(root.style.backgroundColor).toBe("");
    },
  );

  it.each([
    ["power_led", { power: true }, POWER_SYMBOL_PATHS],
    ["mains_led", { mains: true }, MAINS_GLYPH_PATHS],
  ] as const)(
    "B8-CTL-056 B8-CTL-010 the lit glyph of %s lies over the glyph of the art within 0.5 stage px",
    (id, indicators, paths) => {
      const root = renderLamp(id, indicators);
      const svg = root.querySelector("svg");
      const [viewX = 0, viewY = 0, viewWidth = 1] = (svg?.getAttribute("viewBox") ?? "")
        .split(" ")
        .map(Number);
      const drawnScale = Number(svg?.getAttribute("width")) / viewWidth;
      const unit = stagePxPerUnit();
      for (const point of paths.flatMap(samplePath)) {
        const drawnX = Number.parseFloat(root.style.left) + (point.x - viewX) * drawnScale;
        const drawnY = Number.parseFloat(root.style.top) + (point.y - viewY) * drawnScale;
        expect(Math.abs(drawnX - (deviceLayout.image.x + point.x * unit))).toBeLessThan(0.5);
        expect(Math.abs(drawnY - (deviceLayout.image.y + point.y * unit))).toBeLessThan(0.5);
      }
    },
  );

  it("B8-CTL-056 a lit alarm light part is the crescent of the lens filled with a horizontal gradient that follows the profile, peak 0.7", () => {
    const root = renderLamp("alarm_light_right", { rightLight: "red" });
    expect(root.querySelector("path")?.getAttribute("d")).toBe(LENS_PATH);
    const gradient = root.querySelector("linearGradient");
    expect(gradient?.getAttribute("gradientUnits")).toBe("userSpaceOnUse");
    expect([gradient?.getAttribute("x1"), gradient?.getAttribute("x2")]).toEqual(["360", "640"]);
    expect(root.querySelector("path")?.getAttribute("fill")).toBe(`url(#${gradient?.id ?? ""})`);
    const drawn = stops(root);
    expect(
      drawn.map((stop) => LENS_EXTENT.from + stop.offset * (LENS_EXTENT.to - LENS_EXTENT.from)),
    ).toEqual(ALARM_PROFILES.right.map((knot) => knot.x));
    expect(drawn.map((stop) => stop.opacity)).toEqual(
      ALARM_PROFILES.right.map((knot) => ALARM_LIGHT_OPACITY * knot.level),
    );
    expect(drawn.map((stop) => stop.colour)).toEqual(Array(4).fill(SCREEN_THEME.alarmHighFill));
  });

  it("B8-CTL-056 B8-CTL-053 the left part glows blue #4F8FE8 with its own profile; the pictograms stay visible (no opaque fill)", () => {
    const root = renderLamp("alarm_light_left", { leftLight: true });
    const drawn = stops(root);
    expect(drawn.map((stop) => stop.opacity)).toEqual([0, 0.7, 0.7, 0]);
    expect(drawn.map((stop) => stop.colour)).toEqual(Array(4).fill("#4F8FE8"));
    expect(Math.max(...drawn.map((stop) => stop.opacity))).toBeLessThan(1);
  });

  it.each([
    [10, 0.07],
    [50, 0.35],
    [100, 0.7],
  ])(
    "B8-CTL-056 B8-ALM-103 at Alarm Light %i %% the peak of both parts is %f and the shape of the profile does not change",
    (lightPercent, peak) => {
      const right = stops(renderLamp("alarm_light_right", { rightLight: "yellow", lightPercent }));
      const left = stops(renderLamp("alarm_light_left", { leftLight: true, lightPercent }));
      expect(Math.max(...right.map((stop) => stop.opacity))).toBeCloseTo(peak, 10);
      expect(Math.max(...left.map((stop) => stop.opacity))).toBeCloseTo(peak, 10);
      const levels = right.map((stop) => Math.round((stop.opacity / peak) * 1e6) / 1e6);
      expect(levels).toEqual(ALARM_PROFILES.right.map((knot) => knot.level));
    },
  );

  it("B8-CTL-056 changes follow the state in the same frame: the glow appears and disappears with the indicators", () => {
    const device = renderDevice({ setup: INSTANT });
    expect(lamp(device, "power_led").querySelector("svg")).toBeNull();
    fireEvent.pointerDown(powerButton(device), { pointerId: 1, button: 0 });
    expect(lamp(device, "power_led").querySelector("svg")).not.toBeNull();
    expect(lamp(device, "mains_led").querySelector("svg")).not.toBeNull();
    fireEvent.pointerUp(powerButton(device), { pointerId: 1, button: 0 });
    device.host.emit({ type: "setAuxPower", on: false });
    expect(lamp(device, "mains_led").querySelector("svg")).toBeNull();
    expect(lamp(device, "alarm_light_right").querySelector("svg")).not.toBeNull();
  });
});

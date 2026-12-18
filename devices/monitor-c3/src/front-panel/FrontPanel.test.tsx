import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { deviceLayout } from "../layout.generated.js";
import { snapshotOf, startMachine } from "../machine/harness.test-support.js";
import { ledsOf } from "../machine/index.js";
import { plainText } from "../plain-text.js";
import { DIAL_ELEMENT, DIAL_LABEL_KEY, FRONT_CONTROLS } from "./controls.js";
import { FrontPanel } from "./FrontPanel.js";
import { FRONT_LEDS } from "./leds.js";

import type { MachineEvent } from "../machine/index.js";

const i18n = createTranslator({ locale: "en", catalogues });
const czech = createTranslator({ locale: "cs", catalogues });

/** The dial as it appears on screen: 200 px square, centre at (100, 100), press area radius 50. */
const BOX = { left: 0, top: 0, width: 200, height: 200 };
const setPointerCapture = vi.fn<(pointerId: number) => void>();

beforeEach(() => {
  setPointerCapture.mockClear();
  HTMLElement.prototype.setPointerCapture = setPointerCapture;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    ...BOX,
    right: BOX.left + BOX.width,
    bottom: BOX.top + BOX.height,
    x: BOX.left,
    y: BOX.top,
    toJSON: () => ({}),
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A pointer position in client px. */
interface PointerPosition {
  readonly clientX: number;
  readonly clientY: number;
}

/** The rendered panel and the events it sent. */
interface RenderedPanel {
  readonly view: ReturnType<typeof render>;
  readonly events: MachineEvent[];
}

function renderPanel(): RenderedPanel {
  const events: MachineEvent[] = [];
  const leds = ledsOf(snapshotOf(startMachine()));
  const view = render(() => (
    <FrontPanel
      send={(event) => {
        events.push(event);
      }}
      leds={() => leds}
      i18n={i18n}
    />
  ));
  return { view, events };
}

function hotspot(view: ReturnType<typeof render>, id: string): HTMLElement {
  const control = FRONT_CONTROLS.find((entry) => entry.element.id === id);
  if (control === undefined) {
    throw new Error(`No control ${id}`);
  }
  return view.getByRole("button", { name: plainText(i18n, control.labelKey) });
}

function dial(view: ReturnType<typeof render>): HTMLElement {
  return view.getByRole("button", { name: plainText(i18n, DIAL_LABEL_KEY) });
}

/** The groups of C3-CTL-001 that the art shows and the layout elements of each. */
const GROUPS: readonly (readonly [string, readonly string[]])[] = [
  ["Alarm key", ["button_bell"]],
  ["Event key", ["button_event"]],
  ["On/Off key", ["button_on"]],
  ["power supply LED", ["led_power"]],
  ["operating status LED", ["led_operating"]],
  [
    "defibrillation keys",
    ["button_aed", "button_manual", "button_analyse", "button_charge", "button_shock"],
  ],
  ["jog dial", ["button_enter"]],
  ["Back and Home", ["button_back", "button_home"]],
  ["operating mode keys", ["button_monitor", "button_pacer", "button_browser"]],
  [
    "softkeys",
    ["button_a1", "button_a2", "button_a3", "button_a4", "button_a5", "button_a6", "button_a7"],
  ],
];

describe("front panel groups", () => {
  it("C3-CTL-001 draws a hotspot or a lamp for every group of the front that the art shows", () => {
    const { view } = renderPanel();
    const named = new Set(
      view.getAllByRole("button").map((button) => button.getAttribute("data-element-id") ?? ""),
    );
    expect(GROUPS).toHaveLength(10);
    for (const [, ids] of GROUPS) {
      for (const id of ids) {
        const drawn = id.startsWith("led_")
          ? FRONT_LEDS.some((led) => led.element.id === id)
          : named.has(id);
        expect(drawn, id).toBe(true);
      }
    }
  });

  it("C3-CTL-001 gives every key, softkey and the jog dial an accessible name in English and Czech", () => {
    const { view } = renderPanel();
    expect(view.getAllByRole("button")).toHaveLength(21);
    for (const control of FRONT_CONTROLS) {
      expect(plainText(i18n, control.labelKey)).not.toBe(control.labelKey);
      expect(plainText(czech, control.labelKey)).not.toBe(control.labelKey);
    }
    expect(plainText(i18n, DIAL_LABEL_KEY)).toBe("Jog dial");
    expect(plainText(czech, DIAL_LABEL_KEY)).toBe("Otočný ovladač");
    expect(hotspot(view, "button_on").getAttribute("aria-label")).toBe("On/Off");
    expect(hotspot(view, "button_a5").getAttribute("aria-label")).toBe("Softkey 5");
  });

  it("C3-CTL-001 places the 20 key hotspots and the dial on the button elements of the layout", () => {
    const { view } = renderPanel();
    const ids = [...FRONT_CONTROLS.map((control) => control.element.id), DIAL_ELEMENT.id].sort();
    const buttons = Object.keys(deviceLayout.elements).filter((id) => id.startsWith("button_"));
    expect(ids).toEqual([...buttons].sort());
    for (const element of Object.values(deviceLayout.elements)) {
      if (element.id.startsWith("button_")) {
        const button = view.container.querySelector<HTMLElement>(
          `[data-element-id="${element.id}"]`,
        );
        expect(button?.style.left).toBe(`${String(element.x)}px`);
        expect(button?.style.top).toBe(`${String(element.y)}px`);
      }
    }
  });

  it("C3-CTL-009 draws no hotspot for connectors, printer or card reader: only the controls take input", () => {
    const { view } = renderPanel();
    const ids = view.getAllByRole("button").map((button) => button.getAttribute("data-element-id"));
    expect(ids.every((id) => id?.startsWith("button_") === true)).toBe(true);
    expect(view.queryByRole("button", { name: /card|print|connector/iu })).toBeNull();
  });

  it("C3-CTL-009 draws the front image at the layout rectangle with a description", () => {
    const image = renderPanel().view.getByRole("img");
    expect(image.getAttribute("alt")).toBe("Front panel of MonitorC3");
    expect(image.style.width).toBe(`${String(deviceLayout.image.width)}px`);
    expect(image.style.left).toBe(`${String(deviceLayout.image.x)}px`);
  });
});

describe("press and release of the controls", () => {
  it("C3-CTL-053 sends press.<key> on key down and release.<key> on key up for every key and softkey", () => {
    for (const control of FRONT_CONTROLS) {
      const { view, events } = renderPanel();
      const button = view.getByRole("button", { name: plainText(i18n, control.labelKey) });
      fireEvent.keyDown(button, { key: "Enter" });
      expect(events).toEqual([{ type: `press.${control.key}` }]);
      fireEvent.keyUp(button, { key: "Enter" });
      expect(events).toEqual([
        { type: `press.${control.key}` },
        { type: `release.${control.key}` },
      ]);
      cleanup();
    }
  });

  it("C3-CTL-053 sends the release of a held key only when the pointer goes up, however long it was down", () => {
    const { view, events } = renderPanel();
    const monitor = hotspot(view, "button_monitor");
    fireEvent.pointerDown(monitor, { pointerId: 1, button: 0 });
    expect(events).toEqual([{ type: "press.monitor" }]);
    fireEvent.pointerUp(monitor, { pointerId: 1, button: 0 });
    expect(events).toEqual([{ type: "press.monitor" }, { type: "release.monitor" }]);
  });

  it("C3-CTL-031 sends press.soft1 to press.soft7 from the seven softkeys, left to right", () => {
    const { view, events } = renderPanel();
    for (const n of [1, 2, 3, 4, 5, 6, 7]) {
      fireEvent.keyDown(hotspot(view, `button_a${String(n)}`), { key: " " });
    }
    expect(events.map((event) => event.type)).toEqual([
      "press.soft1",
      "press.soft2",
      "press.soft3",
      "press.soft4",
      "press.soft5",
      "press.soft6",
      "press.soft7",
    ]);
  });

  it("C3-CTL-053 sends nothing for a control nobody touches", () => {
    expect(renderPanel().events).toEqual([]);
  });
});

describe("jog dial gestures", () => {
  it("C3-CTL-040 sends one dial.rotate per wheel event, wheel down clockwise", () => {
    const { view, events } = renderPanel();
    fireEvent.wheel(dial(view), { deltaY: 100 });
    fireEvent.wheel(dial(view), { deltaY: -100 });
    expect(events).toEqual([
      { type: "dial.rotate", delta: 1 },
      { type: "dial.rotate", delta: -1 },
    ]);
  });

  it("C3-CTL-040 sends one dial.rotate per 30 degrees of a drag around the dial, clockwise +1", () => {
    const { view, events } = renderPanel();
    const at = (degrees: number): PointerPosition => ({
      clientX: 100 + 90 * Math.cos((degrees * Math.PI) / 180),
      clientY: 100 + 90 * Math.sin((degrees * Math.PI) / 180),
    });
    fireEvent.pointerDown(dial(view), { pointerId: 3, button: 0, ...at(0) });
    fireEvent.pointerMove(dial(view), { pointerId: 3, ...at(65) });
    fireEvent.pointerMove(dial(view), { pointerId: 3, ...at(5) });
    fireEvent.pointerUp(dial(view), { pointerId: 3, ...at(5) });
    expect(setPointerCapture).toHaveBeenCalledWith(3);
    expect(events).toEqual([
      { type: "dial.rotate", delta: 1 },
      { type: "dial.rotate", delta: 1 },
      { type: "dial.rotate", delta: -1 },
    ]);
  });

  it("C3-CTL-051 sends dial.press for a click on the dial centre and not for one on its rim", () => {
    const { view, events } = renderPanel();
    fireEvent.pointerDown(dial(view), { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(dial(view), { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.click(dial(view), { detail: 1, clientX: 100, clientY: 100 });
    expect(events).toEqual([{ type: "dial.press" }]);
    fireEvent.pointerDown(dial(view), { pointerId: 2, button: 0, clientX: 190, clientY: 100 });
    fireEvent.pointerUp(dial(view), { pointerId: 2, clientX: 190, clientY: 100 });
    fireEvent.click(dial(view), { detail: 1, clientX: 190, clientY: 100 });
    expect(events).toEqual([{ type: "dial.press" }]);
  });

  it("C3-CTL-052 turns the focused dial with the arrow keys and presses it with Enter", () => {
    const { view, events } = renderPanel();
    fireEvent.keyDown(dial(view), { key: "ArrowDown" });
    fireEvent.keyDown(dial(view), { key: "ArrowUp" });
    fireEvent.keyDown(dial(view), { key: "Enter" });
    expect(events).toEqual([
      { type: "dial.rotate", delta: 1 },
      { type: "dial.rotate", delta: -1 },
      { type: "dial.press" },
    ]);
  });

  it("C3-CTL-041 sends every detent of a turn of several detents, without acceleration", () => {
    const { view, events } = renderPanel();
    for (let detent = 0; detent < 5; detent += 1) {
      fireEvent.wheel(dial(view), { deltaY: 1000 });
    }
    expect(events).toHaveLength(5);
    expect(events.every((event) => event.type === "dial.rotate")).toBe(true);
  });
});

import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { deviceLayout } from "../layout.generated.js";
import { powerOn, snapshotOf, startMachine } from "../machine/harness.test-support.js";
import { LED_IDS, deriveLeds } from "../machine/index.js";
import { plainText } from "../plain-text.js";
import { DIAL_ELEMENT, DIAL_LABEL_KEY, FRONT_CONTROLS } from "./controls.js";
import { FrontPanel } from "./FrontPanel.js";
import { FRONT_LEDS, LED_COLOURS } from "./leds.js";

import type { LedStates, MachineEvent } from "../machine/index.js";

afterEach(cleanup);

const i18n = createTranslator({ locale: "en", catalogues });

/** The rendered panel and the events it sent. */
interface RenderedPanel {
  readonly view: ReturnType<typeof render>;
  readonly events: MachineEvent[];
}

function renderPanel(leds: LedStates = deriveLeds(snapshotOf(startMachine()), 0)): RenderedPanel {
  const events: MachineEvent[] = [];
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

describe("front panel controls", () => {
  it("L15-CTL-001 has 26 hotspots, one for each control", () => {
    const { view } = renderPanel();
    expect(FRONT_CONTROLS).toHaveLength(26);
    expect(new Set(FRONT_CONTROLS.map((control) => control.id)).size).toBe(26);
    for (const control of FRONT_CONTROLS) {
      const button = view.getByRole("button", { name: plainText(i18n, control.labelKey) });
      expect(button.getAttribute("data-element-id")).toBe(control.element.id);
    }
  });

  it("L15-CTL-070 places a hotspot on every control outline of the layout and nowhere else", () => {
    const outlines = Object.keys(deviceLayout.elements)
      .filter((id) => id.endsWith("_outline") && id !== DIAL_ELEMENT.id)
      .sort();
    expect(FRONT_CONTROLS.map((control) => control.element.id).sort()).toEqual(outlines);
  });

  it("L15-CTL-060 sends press on down and release on up for every control", () => {
    for (const control of FRONT_CONTROLS) {
      const { view, events } = renderPanel();
      const button = view.getByRole("button", { name: plainText(i18n, control.labelKey) });
      fireEvent.keyDown(button, { key: "Enter" });
      expect(events).toEqual([{ type: `press.${control.id}` }]);
      fireEvent.keyUp(button, { key: "Enter" });
      expect(events).toEqual([{ type: `press.${control.id}` }, { type: `release.${control.id}` }]);
      cleanup();
    }
  });

  it("L15-CTL-061 sends nothing for a control nobody touches", () => {
    expect(renderPanel().events).toEqual([]);
  });

  it("L15-CTL-001 names the controls in Czech too", () => {
    const czech = createTranslator({ locale: "cs", catalogues });
    for (const control of FRONT_CONTROLS) {
      expect(plainText(czech, control.labelKey)).not.toBe(control.labelKey);
    }
  });
});

/** The requirement of each control, as the control table of 01-controls gives it. */
const CONTROL_REQUIREMENTS: readonly (readonly [string, string])[] = [
  ["on", "L15-CTL-001"],
  ["energyUp", "L15-CTL-002"],
  ["energyDown", "L15-CTL-002"],
  ["charge", "L15-CTL-003"],
  ["shock", "L15-CTL-004"],
  ["cpr", "L15-CTL-005"],
  ["analyze", "L15-CTL-006"],
  ["lead", "L15-CTL-007"],
  ["size", "L15-CTL-008"],
  ["sync", "L15-CTL-009"],
  ["pacer", "L15-CTL-020"],
  ["rateUp", "L15-CTL-021"],
  ["rateDown", "L15-CTL-021"],
  ["currentUp", "L15-CTL-022"],
  ["currentDown", "L15-CTL-022"],
  ["pause", "L15-CTL-023"],
  ["nibp", "L15-CTL-030"],
  ["alarms", "L15-CTL-031"],
  ["options", "L15-CTL-032"],
  ["event", "L15-CTL-033"],
  ["home", "L15-CTL-034"],
  ["brightness", "L15-CTL-036"],
  ["twelveLead", "L15-CTL-040"],
  ["transmit", "L15-CTL-041"],
  ["eventSummary", "L15-CTL-042"],
  ["print", "L15-CTL-043"],
];

describe("front panel control requirements", () => {
  it("L15-CTL-002 gives every control the requirement of the control table", () => {
    expect(FRONT_CONTROLS.map((control) => [control.id, control.requirement])).toEqual(
      CONTROL_REQUIREMENTS,
    );
  });

  it("L15-CTL-035 keeps the speed dial out of the key hotspots and gives it a rotary control", () => {
    expect(FRONT_CONTROLS.map((control) => control.element.id)).not.toContain(DIAL_ELEMENT.id);
    expect(DIAL_ELEMENT.id).toBe("speed_dial_outline");
  });

  it("L15-CTL-036 sends the display mode key to the machine", () => {
    const { view, events } = renderPanel();
    const button = view.getByRole("button", {
      name: plainText(i18n, "device.monitorL15.control.brightness"),
    });
    fireEvent.keyDown(button, { key: "Enter" });
    expect(events).toEqual([{ type: "press.brightness" }]);
  });
});

describe("front panel speed dial", () => {
  function dial(view: ReturnType<typeof render>): HTMLElement {
    return view.getByRole("button", { name: plainText(i18n, DIAL_LABEL_KEY) });
  }

  it("L15-CTL-050 turns the dial by one detent per arrow key", () => {
    const { view, events } = renderPanel();
    fireEvent.keyDown(dial(view), { key: "ArrowDown" });
    fireEvent.keyDown(dial(view), { key: "ArrowUp" });
    expect(events).toEqual([
      { type: "dial.rotate", delta: 1 },
      { type: "dial.rotate", delta: -1 },
    ]);
  });

  it("L15-CTL-051 presses the dial with Enter", () => {
    const { view, events } = renderPanel();
    fireEvent.keyDown(dial(view), { key: "Enter" });
    expect(events).toEqual([{ type: "dial.press" }]);
  });

  it("L15-CTL-050 sends one event per detent of a mouse wheel step", () => {
    const { view, events } = renderPanel();
    fireEvent.wheel(dial(view), { deltaY: 100 });
    expect(events).toEqual([{ type: "dial.rotate", delta: 1 }]);
  });
});

describe("front panel LEDs", () => {
  function lit(view: ReturnType<typeof render>): readonly string[] {
    return FRONT_LEDS.filter(
      (led) =>
        view.container.querySelector(`[data-led-id="${led.id}"]`)?.getAttribute("data-lit") ===
        "true",
    ).map((led) => led.id);
  }

  it("L15-CTL-080 draws one lamp for each of the 11 LEDs of the machine", () => {
    const { view } = renderPanel();
    expect(FRONT_LEDS.map((led) => led.id).sort()).toEqual([...LED_IDS].sort());
    expect(view.container.querySelectorAll("[data-led-id]")).toHaveLength(11);
  });

  it("L15-CTL-080 places the lamps on the LED elements of the layout", () => {
    const ledElements = Object.keys(deviceLayout.elements)
      .filter((id) => id.endsWith("_led") || id.endsWith("_indicator"))
      .sort();
    expect(FRONT_LEDS.map((led) => led.element.id).sort()).toEqual(ledElements);
  });

  it("L15-CTL-089 lights no lamp while the device is off", () => {
    expect(lit(renderPanel().view)).toEqual([]);
  });

  it("L15-CTL-080 lights the ON lamp while the device is on", () => {
    const harness = startMachine();
    powerOn(harness);
    const { view } = renderPanel(deriveLeds(snapshotOf(harness), harness.clock.now()));
    expect(lit(view)).toContain("on");
  });

  it("L15-CTL-088 lights the key lamps during the lamp test of the boot", () => {
    const harness = startMachine();
    harness.actor.send({ type: "press.on" });
    harness.actor.send({ type: "release.on" });
    const { view } = renderPanel(deriveLeds(snapshotOf(harness), harness.clock.now()));
    expect(lit(view)).toEqual(expect.arrayContaining(["on", "shock", "analyze", "cpr"]));
  });

  it("L15-CTL-092 follows the LED states of the machine", () => {
    const { view } = renderPanel();
    const lamp = view.container.querySelector('[data-led-id="on"]');
    expect(lamp?.getAttribute("aria-hidden")).toBe("true");
    expect(lamp?.getAttribute("data-lit")).toBe("false");
  });
});

describe("front panel LED colours and keys without a lamp", () => {
  const colourOf = (id: string): string | undefined =>
    FRONT_LEDS.find((led) => led.id === id)?.colour;

  it("L15-CTL-080 lights the ON lamp green and the ALARMS lamp amber (L15-CTL-087)", () => {
    expect(colourOf("on")).toBe(LED_COLOURS.green);
    expect(colourOf("alarms")).toBe(LED_COLOURS.amber);
  });

  it("L15-CTL-085 lights the PACER and NIBP lamps yellow-green (L15-CTL-086)", () => {
    expect(colourOf("pacer")).toBe(LED_COLOURS.yellowGreen);
    expect(colourOf("nibp")).toBe(LED_COLOURS.yellowGreen);
  });

  it("L15-CTL-081 puts a lamp on SHOCK, ANALYZE, CPR (L15-CTL-082, L15-CTL-083) and SYNC (L15-CTL-084)", () => {
    for (const id of ["shock", "analyze", "cpr", "sync"]) {
      expect(colourOf(id)).toBeDefined();
    }
  });

  it("L15-CTL-010 draws the service lamp red and dark in normal operation", () => {
    expect(colourOf("service")).toBe(LED_COLOURS.red);
    const harness = startMachine();
    powerOn(harness);
    const { view } = renderPanel(deriveLeds(snapshotOf(harness), harness.clock.now()));
    expect(view.container.querySelector('[data-led-id="service"]')?.getAttribute("data-lit")).toBe(
      "false",
    );
  });

  it("L15-CTL-011 lights the plug lamp on auxiliary power, also while the device is off (L15-CTL-089)", () => {
    const harness = startMachine();
    harness.actor.send({ type: "server.setAux", on: true });
    const { view } = renderPanel(deriveLeds(snapshotOf(harness), harness.clock.now()));
    const lamp = view.container.querySelector('[data-led-id="auxiliary"]');
    expect(lamp?.getAttribute("data-lit")).toBe("true");
  });

  it("L15-CTL-012 draws the battery lamp on the battery symbol of the layout (L15-CTL-090)", () => {
    expect(FRONT_LEDS.find((led) => led.id === "charging")?.element.id).toBe(
      "battery_led_indicator",
    );
  });

  it("L15-CTL-091 draws no lamp for the keys without an LED", () => {
    const withLamp = new Set<string>(FRONT_LEDS.map((led) => led.id));
    for (const id of [
      "twelveLead",
      "transmit",
      "eventSummary",
      "print",
      "options",
      "event",
      "home",
      "lead",
      "size",
      "charge",
      "energyUp",
      "energyDown",
      "rateUp",
      "rateDown",
      "currentUp",
      "currentDown",
      "pause",
    ]) {
      expect(withLamp.has(id)).toBe(false);
    }
  });
});

describe("front panel image", () => {
  it("L15-CTL-070 draws the device image at the layout image rectangle", () => {
    const image = renderPanel().view.getByRole("img");
    expect(image.getAttribute("alt")).toBe("Front panel of MonitorL15");
    expect(image.style.width).toBe(`${String(deviceLayout.image.width)}px`);
    expect(image.style.left).toBe(`${String(deviceLayout.image.x)}px`);
  });
});

import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { deviceLayout } from "../layout.generated.js";
import {
  click,
  powerOn,
  profileWith,
  snapshotOf,
  startMachine,
} from "../machine/harness.test-support.js";
import { ledsOf } from "../machine/index.js";
import { FrontPanel } from "./FrontPanel.js";
import {
  FRONT_LEDS,
  JOG_LIGHT_OPACITY,
  JOG_LIGHT_TINT,
  LED_DARK_FILL,
  LED_GREEN,
  LED_ORANGE,
  lampAppearance,
} from "./leds.js";

import type { Harness } from "../machine/harness.test-support.js";
import type { Leds } from "../machine/index.js";

afterEach(cleanup);

const i18n = createTranslator({ locale: "en", catalogues });

function lamps(harness: Harness): ReturnType<typeof render> {
  const leds = ledsOf(snapshotOf(harness));
  return render(() => <FrontPanel send={() => undefined} leds={() => leds} i18n={i18n} />);
}

function lamp(view: ReturnType<typeof render>, id: string): HTMLElement {
  const element = view.container.querySelector<HTMLElement>(`[data-led-id="${id}"]`);
  if (element === null) {
    throw new Error(`No lamp ${id}`);
  }
  return element;
}

/** The lamp as the start-up pattern shows it now; the panel is drawn again for each look. */
function lampNow(harness: Harness, id: string): HTMLElement {
  cleanup();
  return lamp(lamps(harness), id);
}

describe("LED elements", () => {
  it("C3-CTL-008 has three light sources and no lamp for any key", () => {
    expect(FRONT_LEDS.map((led) => led.id)).toEqual(["power", "operating", "jogdial"]);
    expect(FRONT_LEDS.map((led) => led.element.id)).toEqual([
      "led_power",
      "led_operating",
      "led_jogdial",
    ]);
    const view = lamps(startMachine());
    expect(view.container.querySelectorAll("[data-led-id]")).toHaveLength(3);
  });

  it("C3-CTL-055 places the lamps on the LED elements of the layout and gives them no pointer input", () => {
    const view = lamps(startMachine());
    const expected = {
      power: deviceLayout.elements.led_power,
      operating: deviceLayout.elements.led_operating,
      jogdial: deviceLayout.elements.led_jogdial,
    };
    for (const led of FRONT_LEDS) {
      expect(led.element).toBe(expected[led.id]);
      expect(lamp(view, led.id).style.left).toBe(`${String(expected[led.id].x)}px`);
      expect(lamp(view, led.id).getAttribute("aria-hidden")).toBe("true");
    }
    expect(deviceLayout.elements.led_jogdial.width).toBeCloseTo(
      deviceLayout.elements.button_enter.width,
      1,
    );
  });
});

describe("operating status LED", () => {
  it("C3-CTL-042 is dark with the art's dark fill while the device is off", () => {
    const view = lamps(startMachine());
    expect(lamp(view, "operating").getAttribute("data-lit")).toBe("false");
    expect(lamp(view, "operating").style.backgroundColor).toBe("rgb(103, 104, 109)");
    expect(LED_DARK_FILL).toBe("#67686D");
  });

  it("C3-CTL-042 is green while the device is on and during the shutdown image", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(lampNow(harness, "operating").style.backgroundColor).toBe("rgb(221, 238, 60)");
    expect(LED_GREEN).toBe("#DDEE3C");
    click(harness, "on");
    click(harness, "soft4");
    expect(snapshotOf(harness).matches("shuttingDown")).toBe(true);
    expect(lampNow(harness, "operating").getAttribute("data-lit")).toBe("true");
  });

  it("C3-CTL-042 follows the start-up pattern: lit 0.2 s at +0.8 s, dark 1.0 s, lit from +2.0 s", () => {
    const harness = startMachine();
    click(harness, "on");
    const steps: readonly (readonly [number, string])[] = [
      [799, "false"],
      [1, "true"],
      [199, "true"],
      [1, "false"],
      [999, "false"],
      [1, "true"],
    ];
    for (const [advance, lit] of steps) {
      harness.clock.advanceBy(advance);
      expect(lampNow(harness, "operating").getAttribute("data-lit")).toBe(lit);
    }
  });
});

describe("power supply LED", () => {
  it("C3-CTL-043 is dark on battery operation", () => {
    expect(lamp(lamps(startMachine()), "power").getAttribute("data-lit")).toBe("false");
  });

  it("C3-CTL-043 is green on mains with every battery full, also while the device is off", () => {
    const harness = startMachine({ setup: profileWith({ simulation: { mains: true } }) });
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(lamp(lamps(harness), "power").style.backgroundColor).toBe("rgb(221, 238, 60)");
  });

  it("C3-CTL-043 is orange on mains while an inserted battery is below 100 %", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: { mains: true, battery1: { kind: "charged", chargePercent: 80 } },
      }),
    });
    expect(lamp(lamps(harness), "power").style.backgroundColor).toBe("rgb(255, 160, 48)");
    expect(LED_ORANGE).toBe("#FFA030");
  });
});

describe("jog-dial light", () => {
  it("C3-CTL-044 is drawn only while lit: a red tint at 70 % over the whole cap for 0.6 s from +3.0 s", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceBy(2999);
    expect(lampNow(harness, "jogdial").style.opacity).toBe("0");
    harness.clock.advanceBy(1);
    const lit = lampNow(harness, "jogdial");
    expect(lit.getAttribute("data-lit")).toBe("true");
    expect(lit.style.opacity).toBe("0.7");
    expect(lit.style.backgroundColor).toBe("rgb(255, 42, 26)");
    expect(JOG_LIGHT_TINT).toBe("#FF2A1A");
    expect(JOG_LIGHT_OPACITY).toBe(0.7);
    harness.clock.advanceBy(600);
    expect(lampNow(harness, "jogdial").style.opacity).toBe("0");
  });

  it("C3-CTL-045 never lights the jog-dial light for an alarm: it is dark whenever the start-up is over", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.actor.send({ type: "msg.add", key: "batteryLow" });
    expect(lampNow(harness, "jogdial").getAttribute("data-lit")).toBe("false");
  });
});

describe("lamp look", () => {
  it("C3-CTL-055 draws both status LEDs in every state, dark or in colour, and the jog light only while lit", () => {
    const off: Leds = { operating: "off", power: "off", jogdial: "off" };
    const on: Leds = { operating: "lit", power: "orange", jogdial: "lit" };
    expect(lampAppearance("operating", off)).toEqual({ colour: "#67686D", opacity: 1, lit: false });
    expect(lampAppearance("power", off)).toEqual({ colour: "#67686D", opacity: 1, lit: false });
    expect(lampAppearance("jogdial", off)).toEqual({ colour: "#FF2A1A", opacity: 0, lit: false });
    expect(lampAppearance("operating", on).colour).toBe("#DDEE3C");
    expect(lampAppearance("power", on).colour).toBe("#FFA030");
    expect(lampAppearance("power", { ...on, power: "green" }).colour).toBe("#DDEE3C");
    expect(lampAppearance("jogdial", on)).toEqual({ colour: "#FF2A1A", opacity: 0.7, lit: true });
  });
});

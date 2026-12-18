import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import { FRONT_TEXT, boxOf, elementById, numberAttribute, parseSvg } from "../art.test-support.js";
import { deviceLayout } from "../layout.generated.js";
import { KNOB_ANGLES, MODE_POSITIONS } from "../machine/index.js";
import { FRONT_THEME } from "../screen/theme.js";
import { FrontOverlay } from "./FrontOverlay.js";
import {
  ART_SIZE,
  KEY_ROW,
  LAMP_LENS_PATH,
  MODE_KNOB,
  OK_TICK_PATH,
  SERVICE_CROSS_PATH,
  SHOCK_KEY,
  STATUS_BARS,
} from "./geometry.js";

import type { Point } from "../art.test-support.js";
import type { Indicators, ModePosition } from "../machine/index.js";

const FRONT = parseSvg(FRONT_TEXT);

afterEach(cleanup);

/** Every indicator and key light unlit. */
const UNLIT: Indicators = {
  ledAc: false,
  ledBattery: "off",
  ledService: false,
  ledOk: false,
  lamp: { colour: "none", flashing: false },
  keyBacklight: false,
  alarmPauseLit: false,
  shockLit: false,
};

/** The overlay with the setters a test changes its indicators and knob position through. */
interface OverlayRig {
  readonly root: HTMLElement;
  readonly setIndicators: (next: Indicators) => void;
  readonly setPosition: (next: ModePosition) => void;
}

/** The overlay for indicators and a knob position that a test can change through the setters. */
function overlay(indicators: Indicators = UNLIT, position: ModePosition = "off"): OverlayRig {
  const [light, setIndicators] = createSignal(indicators);
  const [knob, setPosition] = createSignal(position);
  const view = render(() => <FrontOverlay indicators={light} position={knob} />);
  return { root: view.getByTestId("front-overlay"), setIndicators, setPosition };
}

/** A stage point of the layout as art units: the overlay and the art draw in the 1000 x 830 units. */
function unitsOf(stageX: number, stageY: number): Point {
  const unitsPerPx = ART_SIZE.width / deviceLayout.image.width;
  return {
    x: (stageX - deviceLayout.image.x) * unitsPerPx,
    y: (stageY - deviceLayout.image.y) * unitsPerPx,
  };
}

/** The element of an indicator by its id. */
function led(root: HTMLElement, id: string): Element {
  const found = root.querySelector(`[data-led-id="${id}"]`);
  if (found === null) {
    throw new Error(`No element for ${id}`);
  }
  return found;
}

/** The group of a key by its id. */
function key(root: HTMLElement, id: string): Element {
  const found = root.querySelector(`[data-key-id="${id}"]`);
  if (found === null) {
    throw new Error(`No key ${id}`);
  }
  return found;
}

describe("MonitorD3 front face: the mode knob", () => {
  it.each([
    ["manual", 270],
    ["monitor", 315],
    ["off", 0],
    ["pacer", 45],
    ["aed", 90],
  ] as const)(
    "D3-CTL-006 D3-CTL-067 the knob cap, bar and dot are drawn at the angle of the position %s (%i degrees), in the same frame as it changes",
    (position, angle) => {
      const { root, setPosition } = overlay(UNLIT, "off");
      setPosition(position);
      const cap = root.querySelector('[data-testid="mode-knob-cap"]');
      expect(cap?.getAttribute("data-position")).toBe(position);
      expect(cap?.getAttribute("data-angle")).toBe(String(angle));
      const turn = `rotate(${String(angle)} ${String(MODE_KNOB.centre.x)} ${String(MODE_KNOB.centre.y)})`;
      expect(root.querySelector('[data-part="bar"]')?.getAttribute("transform")).toBe(turn);
      expect(root.querySelector('[data-part="dot"]')?.getAttribute("transform")).toBe(turn);
      expect(root.querySelector('[data-part="cap"]')?.getAttribute("transform")).toBeNull();
      expect(KNOB_ANGLES).toMatchObject({ [position]: angle });
    },
  );

  it("D3-CTL-067 the angles are manual 270, monitor 315, off 0, pacer 45 and aed 90 degrees", () => {
    expect(
      MODE_POSITIONS.map((position) =>
        overlay(UNLIT, position)
          .root.querySelector('[data-testid="mode-knob-cap"]')
          ?.getAttribute("data-angle"),
      ),
    ).toEqual(["270", "315", "0", "45", "90"]);
  });

  it("D3-CTL-006 D3-CTL-010 the cap covers the cap of the art: the centre 810, 185 and a radius that equal the centre and the radius of the modeKnob element", () => {
    const { root } = overlay();
    const cap = root.querySelector('[data-part="cap"]');
    expect(cap?.getAttribute("cx")).toBe("810");
    expect(cap?.getAttribute("cy")).toBe("185");
    const element = deviceLayout.elements.modeKnob;
    const centre = unitsOf(element.x + element.width / 2, element.y + element.height / 2);
    expect(centre.x).toBeCloseTo(810, 1);
    expect(centre.y).toBeCloseTo(185, 1);
    const unitsPerPx = ART_SIZE.width / deviceLayout.image.width;
    expect(Number(cap?.getAttribute("r"))).toBeCloseTo((element.width / 2) * unitsPerPx, 1);
    expect(MODE_KNOB.cap.radius).toBe(59);
    expect(MODE_KNOB.centre).toEqual({ x: 810, y: 185 });
  });

  it("D3-CTL-006 the cap, bar and dot are the cap, bar and dot of the art at off: the same centre, size and corner radius", () => {
    const { root } = overlay();
    const art = elementById(FRONT, "mode-knob-cap");
    const cap = root.querySelector('[data-part="cap"]');
    expect([cap?.getAttribute("cx"), cap?.getAttribute("cy"), cap?.getAttribute("r")]).toEqual(
      ["cx", "cy", "rx"].map((name) => String(numberAttribute(art, name))),
    );
    const bar = root.querySelector('[data-part="bar"]');
    const artBar = elementById(FRONT, "mode-knob-bar");
    expect(["x", "y", "width", "height", "rx"].map((name) => bar?.getAttribute(name))).toEqual(
      ["x", "y", "width", "height", "rx"].map((name) => String(numberAttribute(artBar, name))),
    );
    const dot = root.querySelector('[data-part="dot"]');
    const artDot = elementById(FRONT, "mode-knob-dot");
    expect([dot?.getAttribute("cx"), dot?.getAttribute("cy"), dot?.getAttribute("r")]).toEqual(
      ["cx", "cy", "rx"].map((name) => String(numberAttribute(artDot, name))),
    );
    expect(cap?.getAttribute("stroke-width")).toBe(artBarStroke());
  });

  it("D3-CTL-006 the cap, bar and dot use the colours of the theme: #6F95A8 with the edge #557A8C, #9DBFCC and #F28C28", () => {
    const { root } = overlay();
    expect(root.querySelector('[data-part="cap"]')?.getAttribute("fill")).toBe(FRONT_THEME.knobCap);
    expect(root.querySelector('[data-part="cap"]')?.getAttribute("stroke")).toBe(
      FRONT_THEME.knobCapEdge,
    );
    expect(root.querySelector('[data-part="bar"]')?.getAttribute("fill")).toBe(FRONT_THEME.knobBar);
    expect(root.querySelector('[data-part="dot"]')?.getAttribute("fill")).toBe(FRONT_THEME.knobDot);
    expect([
      FRONT_THEME.knobCap,
      FRONT_THEME.knobCapEdge,
      FRONT_THEME.knobBar,
      FRONT_THEME.knobDot,
    ]).toEqual(["#6F95A8", "#557A8C", "#9DBFCC", "#F28C28"]);
  });
});

/** The edge width of the cap of the art as text. */
function artBarStroke(): string {
  return elementById(FRONT, "mode-knob-cap").getAttribute("stroke-width") ?? "";
}

describe("MonitorD3 front face: the alarm lamp", () => {
  it("D3-CTL-070 the unlit lamp draws nothing over the off-white lens of the art: opacity 0 and not lit", () => {
    const { root } = overlay();
    const lamp = led(root, "alarmLamp");
    expect(lamp.getAttribute("data-lit")).toBe("false");
    expect(lamp.getAttribute("fill-opacity")).toBe("0");
  });

  it.each([
    ["yellow", FRONT_THEME.lampYellow, "#DDEB51"],
    ["red", FRONT_THEME.lampRed, "#D2000D"],
  ] as const)(
    "D3-CTL-070 OQ-2401 a lit lamp tints the lens at 70 %% opacity in the lamp colour %s",
    (colour, fill, hex) => {
      const { root } = overlay({ ...UNLIT, lamp: { colour, flashing: false } });
      const lamp = led(root, "alarmLamp");
      expect(lamp.getAttribute("data-lit")).toBe("true");
      expect(lamp.getAttribute("fill")).toBe(fill);
      expect(fill).toBe(hex);
      expect(lamp.getAttribute("fill-opacity")).toBe("0.7");
      expect(FRONT_THEME.lampTintOpacity).toBe(0.7);
    },
  );

  it("D3-CTL-070 the tint is the path LAMP_LENS_PATH, exactly the lens of the art, and follows a change of the lamp in the same frame", () => {
    const { root, setIndicators } = overlay();
    setIndicators({ ...UNLIT, lamp: { colour: "red", flashing: false } });
    const lamp = led(root, "alarmLamp");
    expect(lamp.tagName).toBe("path");
    expect(lamp.getAttribute("d")).toBe(LAMP_LENS_PATH);
    expect(elementById(FRONT, "alarm-lamp-lens").getAttribute("d")).toBe(LAMP_LENS_PATH);
    setIndicators(UNLIT);
    expect(led(root, "alarmLamp").getAttribute("data-lit")).toBe("false");
  });

  it("D3-CTL-070 the lens is flush with the housing top and centred on x 500 within 1 unit", () => {
    const box = boxOf(elementById(FRONT, "alarm-lamp-lens"));
    expect(box.minY).toBe(0);
    expect(Math.abs((box.minX + box.maxX) / 2 - 500)).toBeLessThanOrEqual(1);
  });
});

describe("MonitorD3 front face: the status window", () => {
  it("D3-CTL-071 D3-CTL-072 every indicator is unlit by default: no bar, no coloured glyph", () => {
    const { root } = overlay();
    for (const id of ["ledAc", "ledBattery", "ledService", "ledOk"]) {
      expect(led(root, id).getAttribute("data-lit"), id).toBe("false");
    }
    expect(led(root, "ledService").getAttribute("stroke")).toBe("none");
    expect(led(root, "ledOk").getAttribute("stroke")).toBe("none");
  });

  it("D3-CTL-071 the bars and glyphs lie at their places: ledAc 148, 494, 20 x 4, ledBattery 189, 494, 24 x 4, the cross M231 477 to 245 491 and the tick M271 484 to 288 478, each over the glyph of the art", () => {
    const { root } = overlay({
      ...UNLIT,
      ledAc: true,
      ledBattery: "green",
      ledService: true,
      ledOk: true,
    });
    for (const [id, bar] of [
      ["ledAc", STATUS_BARS.ledAc],
      ["ledBattery", STATUS_BARS.ledBattery],
    ] as const) {
      const element = led(root, id);
      expect(
        ["x", "y", "width", "height", "rx"].map((name) => Number(element.getAttribute(name))),
      ).toEqual([bar.x, bar.y, bar.width, bar.height, bar.radius]);
    }
    expect(STATUS_BARS.ledAc).toEqual({ x: 148, y: 494, width: 20, height: 4, radius: 2 });
    expect(STATUS_BARS.ledBattery).toEqual({ x: 189, y: 494, width: 24, height: 4, radius: 2 });
    expect(led(root, "ledService").getAttribute("d")).toBe(SERVICE_CROSS_PATH);
    expect(led(root, "ledOk").getAttribute("d")).toBe(OK_TICK_PATH);
    expect(SERVICE_CROSS_PATH).toBe(elementById(FRONT, "glyph-service").getAttribute("d"));
    expect(OK_TICK_PATH).toBe(elementById(FRONT, "glyph-ok").getAttribute("d"));
    const glyphs = boxOf(elementById(FRONT, "glyph-ac"));
    expect(STATUS_BARS.ledAc.x).toBeLessThanOrEqual(glyphs.minX);
    expect(STATUS_BARS.ledAc.x + STATUS_BARS.ledAc.width).toBeGreaterThanOrEqual(glyphs.maxX);
    expect(STATUS_BARS.ledAc.y).toBeGreaterThan(glyphs.maxY);
  });

  it("D3-CTL-071 D3-CTL-072 ledAc is a green bar #3CD25A under its glyph", () => {
    const { root } = overlay({ ...UNLIT, ledAc: true });
    const bar = led(root, "ledAc");
    expect(bar.getAttribute("data-lit")).toBe("true");
    expect(bar.getAttribute("fill")).toBe("#3CD25A");
    expect(bar.getAttribute("fill-opacity")).toBe("1");
  });

  it.each([
    ["green", "#3CD25A"],
    ["amber", "#F0A020"],
  ] as const)("D3-CTL-071 D3-CTL-072 ledBattery is a %s bar %s", (colour, hex) => {
    const { root } = overlay({ ...UNLIT, ledBattery: colour });
    const bar = led(root, "ledBattery");
    expect(bar.getAttribute("data-lit")).toBe("true");
    expect(bar.getAttribute("data-colour")).toBe(colour);
    expect(bar.getAttribute("fill")).toBe(hex);
  });

  it("D3-CTL-071 D3-CTL-072 ledService draws its cross red #E0201C, ledOk its tick green #3CD25A", () => {
    const { root } = overlay({ ...UNLIT, ledService: true, ledOk: true });
    expect(led(root, "ledService").getAttribute("stroke")).toBe("#E0201C");
    expect(led(root, "ledService").getAttribute("data-lit")).toBe("true");
    expect(led(root, "ledOk").getAttribute("stroke")).toBe("#3CD25A");
    expect(led(root, "ledOk").getAttribute("data-lit")).toBe("true");
  });

  it("D3-CTL-072 OQ-2402 a flashing ledService alternates red and unlit with its phase: the view draws the phase the indicators give", () => {
    const { root, setIndicators } = overlay({ ...UNLIT, ledService: true });
    expect(led(root, "ledService").getAttribute("data-lit")).toBe("true");
    setIndicators({ ...UNLIT, ledService: false });
    expect(led(root, "ledService").getAttribute("data-lit")).toBe("false");
    setIndicators({ ...UNLIT, ledService: true });
    expect(led(root, "ledService").getAttribute("data-lit")).toBe("true");
  });
});

describe("MonitorD3 front face: key lights", () => {
  it("D3-CTL-073 OQ-2404 in a lit phase of a flashing Shock key the cap is brightened with the ring #FFB070, in a dark phase the art colour shows", () => {
    const { root, setIndicators } = overlay({ ...UNLIT, shockLit: true });
    const lit = key(root, "shock");
    expect(lit.getAttribute("data-lit")).toBe("true");
    const [cap, ring, symbol] = Array.from(lit.children);
    expect(cap?.getAttribute("fill")).toBe(FRONT_THEME.shockLitCap);
    expect(ring?.getAttribute("stroke")).toBe("#FFB070");
    expect([cap, ring, symbol].map((part) => part?.getAttribute("opacity"))).toEqual([
      "1",
      "1",
      "1",
    ]);
    setIndicators(UNLIT);
    expect(key(root, "shock").getAttribute("data-lit")).toBe("false");
    expect(
      Array.from(key(root, "shock").children).map((part) => part.getAttribute("opacity")),
    ).toEqual(["0", "0", "0"]);
  });

  it("D3-CTL-073 D3-CTL-010 the lit Shock key is centred on the shock element: the face r 37 and the ring r 48 at 854, 574", () => {
    const { root } = overlay({ ...UNLIT, shockLit: true });
    const [cap, ring] = Array.from(key(root, "shock").children);
    const element = deviceLayout.elements.shock;
    const centre = unitsOf(element.x + element.width / 2, element.y + element.height / 2);
    expect(centre.x).toBeCloseTo(854, 1);
    expect(centre.y).toBeCloseTo(574, 1);
    for (const part of [cap, ring]) {
      expect(Number(part?.getAttribute("cx"))).toBeCloseTo(centre.x, 1);
      expect(Number(part?.getAttribute("cy"))).toBeCloseTo(centre.y, 1);
    }
    expect(SHOCK_KEY.cap).toEqual({ cx: 854, cy: 574, radius: 37 });
    expect(cap?.getAttribute("r")).toBe("37");
    expect(cap?.getAttribute("stroke-width")).toBe("2");
    expect(ring?.getAttribute("r")).toBe("48");
    expect(ring?.getAttribute("stroke-width")).toBe("4");
    // The lit ring lies just outside the white ring of the art (r 46): it spans r 46 to 50.
    const white = elementById(FRONT, "key-shock-ring");
    expect(SHOCK_KEY.ringRadius - SHOCK_KEY.ringWidth / 2).toBe(numberAttribute(white, "rx"));
    expect(SHOCK_KEY.cap.radius).toBe(numberAttribute(elementById(FRONT, "key-shock"), "rx"));
  });

  it("D3-CTL-073 the lit bolt is the bolt of the art, drawn on top of the brightened face", () => {
    const { root } = overlay({ ...UNLIT, shockLit: true });
    const symbol = Array.from(key(root, "shock").children)[2];
    expect(symbol?.getAttribute("d")).toBe(SHOCK_KEY.symbol);
    expect(SHOCK_KEY.symbol).toBe(elementById(FRONT, "glyph-shock").getAttribute("d"));
  });

  it("D3-CTL-074 the Alarm Pause cap is #BCC5CA with the peach rim #D9BBA6 (2 units) unlit and drawn red #F0607A with the rim while the drive point says paused or off", () => {
    const { root, setIndicators } = overlay({ ...UNLIT, alarmPauseLit: true });
    const cap = key(root, "alarmPause").querySelector("rect");
    expect(cap?.getAttribute("fill")).toBe("#F0607A");
    expect(cap?.getAttribute("data-lit")).toBe("true");
    expect([cap?.getAttribute("stroke"), cap?.getAttribute("stroke-width")]).toEqual([
      "#D9BBA6",
      "2",
    ]);
    setIndicators(UNLIT);
    const unlit = key(root, "alarmPause").querySelector("rect");
    expect(unlit?.getAttribute("fill")).toBe("#BCC5CA");
    expect(unlit?.getAttribute("data-lit")).toBe("false");
    expect([unlit?.getAttribute("stroke"), unlit?.getAttribute("stroke-width")]).toEqual([
      "#D9BBA6",
      "2",
    ]);
    expect([FRONT_THEME.alarmPauseCap, FRONT_THEME.alarmPauseRim]).toEqual(["#BCC5CA", "#D9BBA6"]);
  });

  it("D3-CTL-074 D3-CTL-075 the lit Alarm Pause light is drawn over the backlight: the cap is red and the symbol is backlit white", () => {
    const { root } = overlay({ ...UNLIT, alarmPauseLit: true, keyBacklight: true });
    const group = key(root, "alarmPause");
    expect(group.querySelector("rect")?.getAttribute("fill")).toBe("#F0607A");
    expect(group.querySelector("path")?.getAttribute("stroke")).toBe("#FFFFFF");
  });

  it("D3-CTL-075 the symbols of nibp, alarmPause, event and menu are white #FFFFFF when backlit and dark grey #5A6670 when not", () => {
    const lit = overlay({ ...UNLIT, keyBacklight: true });
    for (const { id } of KEY_ROW) {
      expect(key(lit.root, id).querySelector("path")?.getAttribute("stroke"), id).toBe("#FFFFFF");
      expect(key(lit.root, id).getAttribute("data-backlit")).toBe("true");
    }
    cleanup();
    const unlit = overlay(UNLIT);
    for (const { id } of KEY_ROW) {
      expect(key(unlit.root, id).querySelector("path")?.getAttribute("stroke"), id).toBe("#5A6670");
    }
  });

  it("D3-CTL-074 D3-CTL-075 the caps are drawn again as the pills of the art (rx 17) so that the symbol of the art is covered completely: the other caps #99B4C6 without a rim", () => {
    const { root } = overlay();
    for (const art of KEY_ROW) {
      const cap = key(root, art.id).querySelector("rect");
      const fill = art.id === "alarmPause" ? FRONT_THEME.alarmPauseCap : FRONT_THEME.keyCap;
      expect([
        cap?.getAttribute("x"),
        cap?.getAttribute("y"),
        cap?.getAttribute("width"),
        cap?.getAttribute("height"),
        cap?.getAttribute("rx"),
        cap?.getAttribute("fill"),
      ]).toEqual([
        String(art.cap.x),
        String(art.cap.y),
        String(art.cap.width),
        String(art.cap.height),
        "17",
        fill,
      ]);
      expect(cap?.getAttribute("stroke") === "none", art.id).toBe(art.id !== "alarmPause");
    }
    expect(FRONT_THEME.keyCap).toBe("#99B4C6");
  });

  it("D3-CTL-005 D3-CTL-074 each cap and symbol of the overlay is the cap and the symbol of the art, centred within 1 unit", () => {
    const art: Readonly<Record<string, readonly [string, string]>> = {
      nibp: ["key-nibp", "glyph-nibp"],
      alarmPause: ["key-alarm-pause", "glyph-alarm-pause"],
      event: ["key-event", "glyph-event"],
      menu: ["key-menu", "glyph-menu"],
    };
    for (const row of KEY_ROW) {
      const [capId, glyphId] = art[row.id] ?? ["", ""];
      expect(row.symbol, row.id).toBe(elementById(FRONT, glyphId).getAttribute("d"));
      const cap = boxOf(elementById(FRONT, capId));
      expect([cap.minX, cap.minY, cap.maxX - cap.minX, cap.maxY - cap.minY], row.id).toEqual([
        row.cap.x,
        row.cap.y,
        row.cap.width,
        row.cap.height,
      ]);
    }
  });

  it("D3-CTL-076 lead, gain, the soft keys, the navigation knob, the energy keys and Charge have no light state: the overlay draws only the four key-row keys and the Shock key", () => {
    const { root } = overlay({ ...UNLIT, keyBacklight: true, alarmPauseLit: true, shockLit: true });
    const ids = Array.from(root.querySelectorAll("[data-key-id]")).map((element) =>
      element.getAttribute("data-key-id"),
    );
    expect(ids).toEqual(["nibp", "alarmPause", "event", "menu", "shock"]);
    expect(root.querySelectorAll("button")).toHaveLength(0);
  });
});

describe("MonitorD3 front face: both palettes and pointer input", () => {
  it("D3-CTL-006 the overlay takes no pointer input and is hidden from assistive technology: it holds no button and no focusable element", () => {
    const { root } = overlay({ ...UNLIT, ledAc: true, keyBacklight: true });
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.querySelectorAll("button, a, input, [tabindex]")).toHaveLength(0);
  });

  it("D3-CTL-006 the overlay is placed over the image rectangle of the layout, in the view box of the art", () => {
    const { root } = overlay();
    const { x, y, width, height } = deviceLayout.image;
    expect([root.style.left, root.style.top, root.style.width, root.style.height]).toEqual(
      [x, y, width, height].map((value) => `${String(value)}px`),
    );
    expect(root.getAttribute("viewBox")).toBe("0 0 1000 830");
  });
});

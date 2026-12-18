import { describe, expect, it } from "vitest";
import { z } from "zod";

import { computeSubStagePlacement } from "@openresus/device-sdk/stage";

import { monitorC3 } from "./definition.js";
import { deviceLayout } from "./layout.generated.js";
import { SCREEN_SURFACE } from "./screen/layout.js";

const SVG_FILES = import.meta.glob<string>("../assets/layout.svg", {
  query: "?raw",
  import: "default",
  eager: true,
});
const FRONT_FILES = import.meta.glob<string>("../assets/device-front.svg", {
  query: "?raw",
  import: "default",
  eager: true,
});
const CONFIG_FILES = import.meta.glob<string>("../layout.config.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

const SVG = Object.values(SVG_FILES).join("");
const FRONT = Object.values(FRONT_FILES).join("");

const LayoutConfigSchema = z.object({
  stage: z.object({ x: z.number(), y: z.number(), width: z.number() }),
  centredInWidth: z.number(),
  elements: z.array(z.string()),
});
const CONFIG = LayoutConfigSchema.parse(JSON.parse(Object.values(CONFIG_FILES).join("")));

/** The hotspot IDs of C3-CTL-058, in the order of the specification. */
const SPEC_ELEMENT_IDS = [
  "button_on",
  "button_aed",
  "button_manual",
  "button_analyse",
  "button_charge",
  "button_shock",
  "button_enter",
  "button_monitor",
  "button_pacer",
  "button_browser",
  "button_back",
  "button_home",
  "button_bell",
  "button_event",
  "button_a1",
  "button_a2",
  "button_a3",
  "button_a4",
  "button_a5",
  "button_a6",
  "button_a7",
  "monitor_area",
  "led_power",
  "led_operating",
  "led_jogdial",
];

/** The `monitor_area` rectangle of C3-CTL-007 (OQ-503), the full 4:3 glass, in SVG user units. */
const MONITOR_AREA_UNITS = { x: 88.2637, y: 108.222, width: 402.7984, height: 302.0988 };

/** The view box of `layout.svg`: the part of the front that the stage shows, in SVG user units. */
const VIEW_BOX_UNITS = { x: 74, y: 44, width: 586, height: 416 };

/** The rectangle of the `<image>` of `layout.svg`, which is the view box of `device-front.svg`. */
const IMAGE_UNITS = { x: 0, y: 0, width: 679.7675, height: 474.13333 };

/** One layout rounds to 0.01 px, so a derived value is compared with this tolerance. */
const ROUNDING_PX = 0.03;

/** The value of an attribute of the element with this id, read from the SVG text. */
function attributeOf(elementId: string, attribute: string): number {
  const idStart = SVG.indexOf(`id="${elementId}"`);
  const tagStart = SVG.lastIndexOf("<", idStart);
  const tag = SVG.slice(tagStart, SVG.indexOf(">", idStart) + 1);
  // The attribute name starts after white space (`x=` is not the end of `cx=`).
  const marker = `${attribute}="`;
  for (let at = tag.indexOf(marker); at >= 0; at = tag.indexOf(marker, at + 1)) {
    if (/\s/u.test(tag.charAt(at - 1))) {
      return Number(tag.slice(at + marker.length).split('"')[0]);
    }
  }
  return Number.NaN;
}

function element(id: string): (typeof deviceLayout.elements)[keyof typeof deviceLayout.elements] {
  const found = Object.values(deviceLayout.elements).find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`No layout element ${id}`);
  }
  return found;
}

/** Stage px per SVG user unit. */
const SCALE = deviceLayout.stage.width / VIEW_BOX_UNITS.width;

/**
 * Where the art starts in the stage: the stage box is on a whole pixel (ADR 0026), the art on the
 * old absolute position, so it starts 0.33 px inside the box and ends 0.33 px past it.
 */
const ART_X_PX = 0.33;

describe("MonitorC3 layout configuration", () => {
  it("C3-CTL-058 declares exactly the hotspot, screen and LED IDs of the specification", () => {
    expect([...CONFIG.elements].sort()).toEqual([...SPEC_ELEMENT_IDS].sort());
  });

  it("C3-CTL-058 C3-CTL-002 generates a layout element for every declared ID and no other", () => {
    expect(Object.keys(deviceLayout.elements).sort()).toEqual([...SPEC_ELEMENT_IDS].sort());
    for (const id of SPEC_ELEMENT_IDS) {
      expect(element(id).id).toBe(id);
    }
  });

  it("C3-CTL-002 names the keys, the jog dial and the seven softkeys left to right", () => {
    const softkeys = [1, 2, 3, 4, 5, 6, 7].map((number) => element(`button_a${String(number)}`));
    const centres = softkeys.map((softkey) => softkey.x + softkey.width / 2);
    expect([...centres].sort((left, right) => left - right)).toEqual(centres);
    expect(element("button_enter").width).toBeGreaterThan(element("button_on").width);
    expect(element("button_shock").height).toBeGreaterThan(element("button_on").height);
  });

  it("C3-CTL-058 makes the view box the stage: 1521.35 x 1080 stage px at the origin, which is the manifest stage", () => {
    const { stage } = deviceLayout;
    expect(SVG).toContain('viewBox="74 44 586 416"');
    expect(CONFIG.stage).toEqual({ x: 0, y: 0, width: 1521.35 });
    expect(CONFIG.centredInWidth).toBe(1920);
    expect(stage).toEqual({ x: 0, y: 0, width: 1521.35, height: 1080 });
    expect(SCALE).toBeCloseTo(1080 / VIEW_BOX_UNITS.height, 4);
    expect(monitorC3.manifest.stage).toEqual({ width: stage.width, height: stage.height });
  });

  it("C3-CTL-058 places the front image so that it covers the whole stage", () => {
    const { stage, image } = deviceLayout;
    expect(image.x).toBeCloseTo(stage.x + ART_X_PX + (IMAGE_UNITS.x - VIEW_BOX_UNITS.x) * SCALE, 1);
    expect(image.y).toBeCloseTo(stage.y + (IMAGE_UNITS.y - VIEW_BOX_UNITS.y) * SCALE, 1);
    expect(image.width).toBeCloseTo(IMAGE_UNITS.width * SCALE, 1);
    expect(image.height).toBeCloseTo(IMAGE_UNITS.height * SCALE, 1);
    expect(image.x).toBeLessThanOrEqual(stage.x);
    expect(image.y).toBeLessThanOrEqual(stage.y);
    expect(image.x + image.width).toBeGreaterThanOrEqual(stage.x + stage.width);
    expect(image.y + image.height).toBeGreaterThanOrEqual(stage.y + stage.height);
  });

  it("C3-CTL-058 keeps every hotspot, LED and the screen inside the stage", () => {
    const { stage } = deviceLayout;
    for (const id of SPEC_ELEMENT_IDS) {
      const { x, y, width, height } = element(id);
      expect(x).toBeGreaterThanOrEqual(stage.x);
      expect(y).toBeGreaterThanOrEqual(stage.y);
      expect(x + width).toBeLessThanOrEqual(stage.x + stage.width);
      expect(y + height).toBeLessThanOrEqual(stage.y + stage.height);
    }
  });

  it("C3-CTL-058 draws the front as an svg whose view box is the image rectangle", () => {
    expect(attributeOf("image1", "width")).toBe(IMAGE_UNITS.width);
    expect(attributeOf("image1", "height")).toBe(IMAGE_UNITS.height);
    expect(SVG).toContain('xlink:href="device-front.svg"');
    expect(SVG).not.toContain(".webp");
    expect(FRONT).toMatch(/<svg[^>]*viewBox="0 0 679\.7675 474\.13333"/u);
    expect(FRONT).not.toContain("<image");
  });

  it("C3-CTL-058 clips the front drawing to the view box of the layout", () => {
    expect(FRONT).toMatch(
      /<clipPath id="c3-crop"><rect x="74" y="44" width="586" height="416"\/><\/clipPath>/u,
    );
    expect(FRONT).toContain('clip-path="url(#c3-crop)"');
    expect(FRONT).not.toContain("<text");
  });
});

describe("MonitorC3 layout fixes", () => {
  it("C3-CTL-003 names the fifth softkey button_a5 with its geometry unchanged", () => {
    expect(SVG).not.toContain("button_manual-6-7-10");
    expect(attributeOf("button_a5", "x")).toBeCloseTo(322.1368, 3);
    expect(attributeOf("button_a5", "y")).toBeCloseTo(423.3963, 4);
    expect(attributeOf("button_a5", "width")).toBeCloseTo(46.3912, 3);
    expect(attributeOf("button_a5", "height")).toBeCloseTo(27.501402, 4);
  });

  it("C3-CTL-004 adds the LED ellipses led_power and led_operating of rx 4.50 and ry 4.2 units", () => {
    expect(SVG).toMatch(/<ellipse[^>]*id="led_power"/u);
    expect(SVG).toMatch(/<ellipse[^>]*id="led_operating"/u);
    expect(attributeOf("led_power", "cx")).toBeCloseTo(620.8579, 3);
    expect(attributeOf("led_power", "cy")).toBe(51.99);
    expect(attributeOf("led_operating", "cx")).toBeCloseTo(620.7187, 3);
    expect(attributeOf("led_operating", "cy")).toBe(72.63);
    for (const id of ["led_power", "led_operating"]) {
      expect(attributeOf(id, "rx")).toBeCloseTo(4.4961, 4);
      expect(attributeOf(id, "ry")).toBe(4.2);
      expect(element(id).shape).toBe("ellipse");
      expect(element(id).width).toBeCloseTo(2 * 4.4961 * SCALE, 1);
      expect(element(id).height).toBeCloseTo(2 * 4.2 * SCALE, 1);
    }
  });

  it("C3-CTL-005 adds led_jogdial with the geometry of button_enter", () => {
    expect(SVG).toMatch(/<ellipse[^>]*id="led_jogdial"/u);
    expect(attributeOf("led_jogdial", "cx")).toBeCloseTo(599.5121, 3);
    expect(attributeOf("led_jogdial", "cy")).toBe(263.35);
    expect(attributeOf("led_jogdial", "rx")).toBeCloseTo(46.8344, 3);
    expect(attributeOf("led_jogdial", "ry")).toBe(45.84);
    const dial = element("button_enter");
    const light = element("led_jogdial");
    expect(light.shape).toBe("ellipse");
    // The light is given to 0.01 unit (C3-CTL-005), the dial to more digits.
    const tolerance = 0.01 * SCALE + ROUNDING_PX;
    expect(Math.abs(light.x - dial.x)).toBeLessThanOrEqual(tolerance);
    expect(Math.abs(light.y - dial.y)).toBeLessThanOrEqual(tolerance);
    expect(Math.abs(light.width - dial.width)).toBeLessThanOrEqual(tolerance);
    expect(Math.abs(light.height - dial.height)).toBeLessThanOrEqual(tolerance);
  });

  it("C3-CTL-006 adds no print key: the art has none", () => {
    expect(SVG.toLowerCase()).not.toContain("print");
    expect(CONFIG.elements.some((id) => id.toLowerCase().includes("print"))).toBe(false);
    expect(Object.keys(deviceLayout.elements).some((id) => id.includes("print"))).toBe(false);
  });

  it("C3-CTL-007 OQ-503 sets monitor_area to the full 4:3 glass of the front", () => {
    expect(attributeOf("monitor_area", "x")).toBe(MONITOR_AREA_UNITS.x);
    expect(attributeOf("monitor_area", "y")).toBe(MONITOR_AREA_UNITS.y);
    expect(attributeOf("monitor_area", "width")).toBe(MONITOR_AREA_UNITS.width);
    expect(attributeOf("monitor_area", "height")).toBe(MONITOR_AREA_UNITS.height);
    const width = attributeOf("monitor_area", "width");
    const height = attributeOf("monitor_area", "height");
    expect(Math.abs(width / height - 4 / 3)).toBeLessThan(1e-4);
  });

  it("C3-CTL-007 gives the generated monitor_area the aspect 4:3", () => {
    const area = element("monitor_area");
    expect(area.shape).toBe("rect");
    expect(area.width / area.height).toBeCloseTo(640 / 480, 3);
    // 236.36 on the old absolute position minus the whole stage offset 199 (ADR 0026).
    expect(area.x).toBe(37.36);
    const { stage } = deviceLayout;
    expect(area.x).toBeCloseTo(
      stage.x + ART_X_PX + (MONITOR_AREA_UNITS.x - VIEW_BOX_UNITS.x) * SCALE,
      1,
    );
    expect(area.y).toBeCloseTo(stage.y + (MONITOR_AREA_UNITS.y - VIEW_BOX_UNITS.y) * SCALE, 1);
    expect(area.width).toBeCloseTo(MONITOR_AREA_UNITS.width * SCALE, 1);
    expect(area.height).toBeCloseTo(MONITOR_AREA_UNITS.height * SCALE, 1);
  });
});

describe("MonitorC3 screen fit", () => {
  it("C3-SCR-099 maps monitor_area to 640 x 480 logical px with one uniform scale and no letterbox", () => {
    const area = element("monitor_area");
    const placement = computeSubStagePlacement(SCREEN_SURFACE, area);
    expect(SCREEN_SURFACE).toEqual({ width: 640, height: 480 });
    expect(placement.scale).toBeCloseTo(area.width / 640, 4);
    expect(placement.scale).toBeCloseTo(area.height / 480, 4);
    expect(Math.abs(placement.x - area.x)).toBeLessThan(ROUNDING_PX);
    expect(Math.abs(placement.y - area.y)).toBeLessThan(ROUNDING_PX);
  });

  it("C3-SCR-099 makes 1 logical px 0.629373 SVG units, which is 1.6339 stage px", () => {
    const area = element("monitor_area");
    const placement = computeSubStagePlacement(SCREEN_SURFACE, area);
    const unitsPerLogicalPx = placement.scale / SCALE;
    expect(unitsPerLogicalPx).toBeCloseTo(0.629373, 3);
    expect(MONITOR_AREA_UNITS.width / 640).toBeCloseTo(0.629373, 6);
    expect(MONITOR_AREA_UNITS.height / 480).toBeCloseTo(0.629373, 6);
    // 1 logical px in stage px on the full-height stage: 0.629373 units x 1080 / 416 px per unit.
    expect(placement.scale).toBeCloseTo(0.629373 * (1080 / 416), 3);
    expect(placement.scale).toBeCloseTo(1.6339, 3);
  });
});

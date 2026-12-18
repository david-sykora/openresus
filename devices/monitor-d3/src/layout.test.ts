import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  CONFIG_TEXT,
  FRONT_TEXT,
  LAYOUT_TEXT,
  boxOf,
  centreOf,
  elementById,
  numberAttribute,
  parseSvg,
} from "./art.test-support.js";
import { monitorD3 } from "./definition.js";
import { MODE_KNOB, SHOCK_KEY } from "./front-panel/geometry.js";
import { deviceLayout } from "./layout.generated.js";
import { SOFT_LABEL_SLOTS } from "./screen/layout.js";

const LayoutConfigSchema = z.object({
  svg: z.string(),
  output: z.string(),
  imageElementId: z.string(),
  stage: z.object({ x: z.number(), y: z.number(), width: z.number() }),
  centredInWidth: z.number(),
  elements: z.array(z.string()),
});
const CONFIG = LayoutConfigSchema.parse(JSON.parse(CONFIG_TEXT));
const LAYOUT = parseSvg(LAYOUT_TEXT);
const FRONT = parseSvg(FRONT_TEXT);

/** An element of D3-CTL-010: its shape and its bounding box in art units. */
interface SpecBox {
  readonly id: string;
  readonly shape: "rect" | "ellipse";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** The id of the element of the art that draws this control or indicator. */
  readonly drawnAs: string;
}

/** The geometry of the layout table of 01-controls (D3-CTL-010): a `rect` as x, y, w, h and an `ellipse` by its bounding box. */
const SPEC_BOXES: readonly SpecBox[] = [
  { id: "screen", shape: "rect", x: 119, y: 104, width: 545, height: 309, drawnAs: "glass-body" },
  {
    id: "alarmLamp",
    shape: "rect",
    x: 428,
    y: 0,
    width: 144,
    height: 29,
    drawnAs: "alarm-lamp-lens",
  },
  { id: "lead", shape: "rect", x: 24, y: 111, width: 56, height: 44, drawnAs: "key-lead" },
  { id: "gain", shape: "rect", x: 24, y: 181, width: 56, height: 44, drawnAs: "key-gain" },
  { id: "ledAc", shape: "rect", x: 145, y: 469, width: 26, height: 30, drawnAs: "glyph-ac" },
  {
    id: "ledBattery",
    shape: "rect",
    x: 188,
    y: 469,
    width: 26,
    height: 30,
    drawnAs: "glyph-battery",
  },
  {
    id: "ledService",
    shape: "rect",
    x: 225,
    y: 469,
    width: 26,
    height: 30,
    drawnAs: "glyph-service",
  },
  { id: "ledOk", shape: "rect", x: 266, y: 469, width: 26, height: 30, drawnAs: "glyph-ok" },
  {
    id: "soft1",
    shape: "ellipse",
    x: 446.5,
    y: 461.5,
    width: 47,
    height: 47,
    drawnAs: "key-soft1",
  },
  {
    id: "soft2",
    shape: "ellipse",
    x: 526.5,
    y: 461.5,
    width: 47,
    height: 47,
    drawnAs: "key-soft2",
  },
  {
    id: "soft3",
    shape: "ellipse",
    x: 606.5,
    y: 461.5,
    width: 47,
    height: 47,
    drawnAs: "key-soft3",
  },
  { id: "nibp", shape: "rect", x: 133, y: 569, width: 70, height: 34, drawnAs: "key-nibp" },
  {
    id: "alarmPause",
    shape: "rect",
    x: 235,
    y: 569,
    width: 70,
    height: 34,
    drawnAs: "key-alarm-pause",
  },
  { id: "event", shape: "rect", x: 335, y: 569, width: 70, height: 34, drawnAs: "key-event" },
  { id: "menu", shape: "rect", x: 436, y: 569, width: 70, height: 34, drawnAs: "key-menu" },
  {
    id: "navKnob",
    shape: "ellipse",
    x: 543.5,
    y: 540.5,
    width: 93,
    height: 93,
    drawnAs: "nav-knob-body",
  },
  {
    id: "modeKnob",
    shape: "ellipse",
    x: 751,
    y: 126,
    width: 118,
    height: 118,
    drawnAs: "mode-knob-cap",
  },
  {
    id: "modeKnobManual",
    shape: "rect",
    x: 694,
    y: 173,
    width: 57,
    height: 129,
    drawnAs: "label-manual-block",
  },
  {
    id: "modeKnobMonitor",
    shape: "rect",
    x: 697,
    y: 103,
    width: 70,
    height: 26,
    drawnAs: "label-monitor",
  },
  { id: "modeKnobOff", shape: "rect", x: 792, y: 91, width: 40, height: 26, drawnAs: "label-off" },
  {
    id: "modeKnobPacer",
    shape: "rect",
    x: 875,
    y: 101,
    width: 54,
    height: 26,
    drawnAs: "label-pacer",
  },
  { id: "modeKnobAed", shape: "rect", x: 885, y: 177, width: 44, height: 28, drawnAs: "label-aed" },
  {
    id: "energyDown",
    shape: "rect",
    x: 796,
    y: 309,
    width: 52,
    height: 46,
    drawnAs: "key-energy-down",
  },
  {
    id: "energyUp",
    shape: "rect",
    x: 856,
    y: 309,
    width: 48,
    height: 46,
    drawnAs: "key-energy-up",
  },
  { id: "charge", shape: "rect", x: 810, y: 405, width: 84, height: 84, drawnAs: "key-charge" },
  { id: "shock", shape: "ellipse", x: 808, y: 528, width: 92, height: 92, drawnAs: "key-shock" },
];

const SPEC_ELEMENT_IDS = SPEC_BOXES.map((box) => box.id);

/** The glyphs of the keys with the id of the cap each is drawn on (D3-CTL-005, D3-CTL-010). */
const GLYPHS: readonly (readonly [string, string])[] = [
  ["glyph-lead", "key-lead"],
  ["glyph-gain", "key-gain"],
  ["glyph-nibp", "key-nibp"],
  ["glyph-alarm-pause", "key-alarm-pause"],
  ["glyph-event", "key-event"],
  ["glyph-menu", "key-menu"],
  ["glyph-soft1", "key-soft1"],
  ["glyph-soft2", "key-soft2"],
  ["glyph-soft3", "key-soft3"],
  ["glyph-shock", "key-shock"],
];

/** The five position label elements of the mode knob (D3-CTL-010). */
const POSITION_LABELS: readonly string[] = [
  "modeKnobManual",
  "modeKnobMonitor",
  "modeKnobOff",
  "modeKnobPacer",
  "modeKnobAed",
];

/** The centre of the mode knob cap and its radius in art units (D3-CTL-010). */
const KNOB_CENTRE = { x: 810, y: 185 } as const;
const KNOB_RADIUS = 59;

/** How far a hotspot may reach over the edge of its tile: `modeKnobOff` starts 2 units above tile 1 (the table of 01). */
const TILE_REACH_UNITS = 2;

/** The elements of the therapy column with the id of the tile of the art that holds each (D3-CTL-008). */
const THERAPY_PLACES: readonly (readonly [string, string])[] = [
  ["modeKnob", "tile-mode"],
  ["modeKnobManual", "tile-mode"],
  ["modeKnobMonitor", "tile-mode"],
  ["modeKnobOff", "tile-mode"],
  ["modeKnobPacer", "tile-mode"],
  ["modeKnobAed", "tile-mode"],
  ["energyDown", "tile-mode"],
  ["energyUp", "tile-mode"],
  ["charge", "tile-charge"],
  ["shock", "tile-shock"],
];

/** How far a drawn control may lie from the centre of its element (D3-CTL-010), in art units. */
const CENTRE_TOLERANCE_UNITS = 2;

/** How far a symbol may lie from the centre of its key, in art units (D3-CTL-005). */
const SYMBOL_TOLERANCE_UNITS = 1;

/** How far the centre of a soft key may lie from the centre of its on-screen label slot, in art units (D3-CTL-010). */
const SOFT_SLOT_TOLERANCE_UNITS = 4;

/** The element whose drawn block is wider than its hotspot (D3-CTL-010). */
const WIDER_THAN_ELEMENT = "modeKnobManual";

/** The tolerance of the layout table against `layout.svg`, in art units (D3-CTL-010). */
const TABLE_TOLERANCE_UNITS = 0.5;

/** Stage px per art unit (D3-CTL-011). */
const SCALE = 1301.2 / 1000;

/**
 * Where the art starts in the stage: the stage box is on a whole pixel (ADR 0026), the art is not,
 * so it starts 0.4 px inside the box and ends 0.4 px past it.
 */
const ART_X_PX = 0.4;

function element(id: string): (typeof deviceLayout.elements)[keyof typeof deviceLayout.elements] {
  const found = Object.values(deviceLayout.elements).find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`No layout element ${id}`);
  }
  return found;
}

/** The bounding box of a layout element in art units: an `ellipse` by centre and radii, a `rect` by x, y, w, h. */
function measuredBox(node: Element): Pick<SpecBox, "x" | "y" | "width" | "height"> {
  if (node.tagName === "ellipse") {
    return {
      x: numberAttribute(node, "cx") - numberAttribute(node, "rx"),
      y: numberAttribute(node, "cy") - numberAttribute(node, "ry"),
      width: 2 * numberAttribute(node, "rx"),
      height: 2 * numberAttribute(node, "ry"),
    };
  }
  return {
    x: numberAttribute(node, "x"),
    y: numberAttribute(node, "y"),
    width: numberAttribute(node, "width"),
    height: numberAttribute(node, "height"),
  };
}

describe("MonitorD3 layout.svg", () => {
  it("D3-CTL-010 has the view box of the whole art and the front image over all of it", () => {
    expect(LAYOUT.documentElement.getAttribute("viewBox")).toBe("0 0 1000 830");
    expect(FRONT.documentElement.getAttribute("viewBox")).toBe("0 0 1000 830");
    const image = elementById(LAYOUT, "image1");
    expect(image.tagName).toBe("image");
    expect(image.getAttribute("href")).toBe("device-front.svg");
    expect([0, 0, 1000, 830]).toEqual(
      ["x", "y", "width", "height"].map((name) => numberAttribute(image, name)),
    );
    expect(LAYOUT_TEXT).not.toContain("data:");
  });

  it("D3-CTL-010 has exactly the 26 elements of the layout table in this order", () => {
    const ids = [...LAYOUT.querySelectorAll("[id]")].map((node) => node.id);
    expect(ids).toEqual(["image1", ...SPEC_ELEMENT_IDS]);
    expect(SPEC_ELEMENT_IDS).toHaveLength(26);
  });

  it.each(SPEC_BOXES)(
    "D3-CTL-010 gives $id the geometry of the table in art units within 0.5 unit",
    (box) => {
      const node = elementById(LAYOUT, box.id);
      expect(node.tagName).toBe(box.shape);
      const measured = measuredBox(node);
      const pairs: readonly (readonly [string, number, number])[] = [
        ["x", measured.x, box.x],
        ["y", measured.y, box.y],
        ["width", measured.width, box.width],
        ["height", measured.height, box.height],
      ];
      for (const [side, actual, expected] of pairs) {
        expect(Math.abs(actual - expected), `${box.id} ${side}`).toBeLessThanOrEqual(
          TABLE_TOLERANCE_UNITS,
        );
      }
    },
  );

  it.each(SPEC_BOXES.filter(({ id }) => id !== WIDER_THAN_ELEMENT))(
    "D3-CTL-010 draws $id centred in its element within 2 units",
    ({ id, drawnAs }) => {
      const spec = measuredBox(elementById(LAYOUT, id));
      const drawn = centreOf(elementById(FRONT, drawnAs));
      expect(Math.abs(drawn.x - (spec.x + spec.width / 2)), id).toBeLessThanOrEqual(
        CENTRE_TOLERANCE_UNITS,
      );
      expect(Math.abs(drawn.y - (spec.y + spec.height / 2)), id).toBeLessThanOrEqual(
        CENTRE_TOLERANCE_UNITS,
      );
    },
  );

  it.each(GLYPHS)(
    "D3-CTL-010 D3-CTL-005 draws the symbol %s centred on its key %s within 1 unit",
    (glyph, cap) => {
      const symbol = centreOf(elementById(FRONT, glyph));
      const key = centreOf(elementById(FRONT, cap));
      expect(Math.abs(symbol.x - key.x), glyph).toBeLessThanOrEqual(SYMBOL_TOLERANCE_UNITS);
      expect(Math.abs(symbol.y - key.y), glyph).toBeLessThanOrEqual(SYMBOL_TOLERANCE_UNITS);
    },
  );

  it("D3-CTL-010 draws the blue block of modeKnobManual wider than its element: the element lies inside the block (694 to 775), its right edge is the left edge of the knob cap", () => {
    const element = measuredBox(elementById(LAYOUT, WIDER_THAN_ELEMENT));
    const block = boxOf(elementById(FRONT, "label-manual-block"));
    expect(element.x).toBeGreaterThanOrEqual(block.minX);
    expect(element.y).toBeGreaterThanOrEqual(block.minY);
    expect(element.x + element.width).toBeLessThanOrEqual(block.maxX);
    expect(element.y + element.height).toBeLessThanOrEqual(block.maxY);
    expect(block.maxX - block.minX).toBeGreaterThan(element.width);
  });

  it.each([
    ["soft1", SOFT_LABEL_SLOTS[0]],
    ["soft2", SOFT_LABEL_SLOTS[1]],
    ["soft3", SOFT_LABEL_SLOTS[2]],
  ] as const)(
    "D3-CTL-010 D3-SCR-053 the centre of %s lies within 4 units of the centre of its on-screen label slot (mapped with the per-axis scale of the screen element)",
    (id, slot) => {
      const screen = measuredBox(elementById(LAYOUT, "screen"));
      const key = measuredBox(elementById(LAYOUT, id));
      const slotX = screen.x + ((slot.left + slot.right) / 2 / 800) * screen.width;
      const slotY = screen.y + ((slot.top + slot.bottom) / 2 / 480) * screen.height;
      expect(Math.abs(key.x + key.width / 2 - slotX), `${id} x`).toBeLessThanOrEqual(
        SOFT_SLOT_TOLERANCE_UNITS,
      );
      // The label slot lies above the key (it is the label of the key), so only the x offset is bound.
      expect(slotY, `${id} slot above the key`).toBeLessThan(key.y);
    },
  );

  it("D3-CTL-010 the four key-row pills and the navigation knob lie on one axis: the cap centres y 586, the knob centre y 587 within 1 unit; the knob recess and the strip touch", () => {
    for (const id of ["nibp", "alarmPause", "event", "menu"]) {
      const cap = measuredBox(elementById(LAYOUT, id));
      expect(cap.y + cap.height / 2, id).toBe(586);
    }
    const knob = measuredBox(elementById(LAYOUT, "navKnob"));
    expect(Math.abs(knob.y + knob.height / 2 - 586)).toBeLessThanOrEqual(1);
    const recess = boxOf(elementById(FRONT, "nav-knob-recess"));
    const strip = boxOf(elementById(FRONT, "key-strip"));
    expect(Math.abs(recess.minX - strip.maxX)).toBeLessThanOrEqual(1);
    expect(recess.minY).toBeLessThan(strip.minY);
    expect(recess.maxY).toBeGreaterThan(strip.maxY);
  });

  it("D3-CTL-010 the status window and the four indicator elements share the soft-key centre line: the element centres lie at y 484 within 1 unit of the soft keys", () => {
    for (const id of ["ledAc", "ledBattery", "ledService", "ledOk"]) {
      const led = measuredBox(elementById(LAYOUT, id));
      expect(Math.abs(led.y + led.height / 2 - 484), id).toBeLessThanOrEqual(0.5);
    }
  });

  it.each(POSITION_LABELS)(
    "D3-CTL-010 no point of the knob cap disc (r 59 around 810, 185) lies in %s",
    (id) => {
      const label = measuredBox(elementById(LAYOUT, id));
      const nearestX = Math.min(Math.max(KNOB_CENTRE.x, label.x), label.x + label.width);
      const nearestY = Math.min(Math.max(KNOB_CENTRE.y, label.y), label.y + label.height);
      expect(
        Math.hypot(nearestX - KNOB_CENTRE.x, nearestY - KNOB_CENTRE.y),
        id,
      ).toBeGreaterThanOrEqual(KNOB_RADIUS);
    },
  );

  it("D3-CTL-010 gives the mode knob the centre 810, 185 and the radius 59, and the label hotspots a clear lead over the knob on every side", () => {
    const knob = measuredBox(elementById(LAYOUT, "modeKnob"));
    expect({ x: knob.x + knob.width / 2, y: knob.y + knob.height / 2 }).toEqual(KNOB_CENTRE);
    expect(knob.width / 2).toBe(KNOB_RADIUS);
    const manual = measuredBox(elementById(LAYOUT, "modeKnobManual"));
    // The blue block left of the cap: its right edge is the leftmost point of the cap disc.
    expect(manual.x + manual.width).toBe(KNOB_CENTRE.x - KNOB_RADIUS);
  });

  it.each(THERAPY_PLACES)(
    "D3-CTL-010 keeps %s inside its tile %s of the art (within 2 units)",
    (id, tileId) => {
      const element = measuredBox(elementById(LAYOUT, id));
      const tile = boxOf(elementById(FRONT, tileId));
      expect(element.x, id).toBeGreaterThanOrEqual(tile.minX - TILE_REACH_UNITS);
      expect(element.y, id).toBeGreaterThanOrEqual(tile.minY - TILE_REACH_UNITS);
      expect(element.x + element.width, id).toBeLessThanOrEqual(tile.maxX + TILE_REACH_UNITS);
      expect(element.y + element.height, id).toBeLessThanOrEqual(tile.maxY + TILE_REACH_UNITS);
    },
  );

  it("D3-CTL-010 the overlay geometry equals the centres of modeKnob and shock", () => {
    const knob = measuredBox(elementById(LAYOUT, "modeKnob"));
    expect(MODE_KNOB.centre).toEqual({ x: knob.x + knob.width / 2, y: knob.y + knob.height / 2 });
    expect(MODE_KNOB.cap).toMatchObject({ cx: MODE_KNOB.centre.x, cy: MODE_KNOB.centre.y });
    // The bar spans the whole cap along its axis and the dot lies on that axis (D3-CTL-006).
    expect(MODE_KNOB.bar.x + MODE_KNOB.bar.width / 2).toBe(MODE_KNOB.centre.x);
    expect(MODE_KNOB.bar.y + MODE_KNOB.bar.height / 2).toBe(MODE_KNOB.centre.y);
    expect(MODE_KNOB.dot.cx).toBe(MODE_KNOB.centre.x);
    const shock = measuredBox(elementById(LAYOUT, "shock"));
    expect(SHOCK_KEY.cap.cx).toBe(shock.x + shock.width / 2);
    expect(SHOCK_KEY.cap.cy).toBe(shock.y + shock.height / 2);
  });
});

describe("MonitorD3 layout configuration", () => {
  it("D3-CTL-012 declares exactly the ids of D3-CTL-010", () => {
    expect([...CONFIG.elements].sort()).toEqual([...SPEC_ELEMENT_IDS].sort());
    expect(CONFIG.svg).toBe("assets/layout.svg");
    expect(CONFIG.output).toBe("src/layout.generated.ts");
    expect(CONFIG.imageElementId).toBe("image1");
  });

  it("D3-CTL-012 generates a layout element for every declared id and no other", () => {
    expect(Object.keys(deviceLayout.elements).sort()).toEqual([...SPEC_ELEMENT_IDS].sort());
    for (const id of SPEC_ELEMENT_IDS) {
      expect(element(id).id).toBe(id);
    }
  });

  it("D3-CTL-011 makes the view box the stage: 1301.20 x 1080 stage px at the origin, which is the manifest stage", () => {
    expect(CONFIG.stage).toEqual({ x: 0, y: 0, width: 1301.2 });
    expect(CONFIG.centredInWidth).toBe(1920);
    const { stage, image } = deviceLayout;
    expect(stage).toEqual({ x: 0, y: 0, width: 1301.2, height: 1080 });
    // The stage box is on a whole pixel, 309, the art starts at 309.4 (ADR 0026).
    expect(image).toEqual({ ...stage, x: 0.4 });
    expect(monitorD3.manifest.stage).toEqual({ width: stage.width, height: stage.height });
  });

  it("D3-CTL-011 puts the screen at 709.15 x 402.07 stage px at x 155.24, y 135.32 (0.88644 stage px per logical px horizontally, 0.83765 vertically)", () => {
    const area = element("screen");
    expect(area.shape).toBe("rect");
    expect(Math.abs(area.x - 155.24)).toBeLessThanOrEqual(0.02);
    expect(Math.abs(area.y - 135.32)).toBeLessThanOrEqual(0.02);
    expect(Math.abs(area.width - 709.15)).toBeLessThanOrEqual(0.02);
    expect(Math.abs(area.height - 402.07)).toBeLessThanOrEqual(0.02);
    const horizontal = area.width / 800;
    const vertical = area.height / 480;
    expect(horizontal).toBeCloseTo(0.88644, 5);
    expect(vertical).toBeCloseTo(0.83765, 5);
    expect(Math.abs(horizontal / vertical - 1.0583)).toBeLessThan(0.0005);
    // In art units: 0.68125 horizontally and 0.64375 vertically per logical px.
    expect(horizontal / SCALE).toBeCloseTo(0.68125, 5);
    expect(vertical / SCALE).toBeCloseTo(0.64375, 5);
  });

  it("D3-CTL-012 derives every generated element from its art geometry", () => {
    const { stage } = deviceLayout;
    for (const box of SPEC_BOXES) {
      const generated = element(box.id);
      expect(generated.shape, box.id).toBe(box.shape);
      expect(generated.x, box.id).toBeCloseTo(stage.x + ART_X_PX + box.x * SCALE, 1);
      expect(generated.y, box.id).toBeCloseTo(stage.y + box.y * SCALE, 1);
      expect(generated.width, box.id).toBeCloseTo(box.width * SCALE, 1);
      expect(generated.height, box.id).toBeCloseTo(box.height * SCALE, 1);
    }
  });

  it("D3-CTL-012 keeps every element inside the stage", () => {
    const { stage } = deviceLayout;
    for (const id of SPEC_ELEMENT_IDS) {
      const { x, y, width, height } = element(id);
      expect(x, id).toBeGreaterThanOrEqual(stage.x);
      expect(y, id).toBeGreaterThanOrEqual(stage.y);
      expect(x + width, id).toBeLessThanOrEqual(stage.x + stage.width);
      expect(y + height, id).toBeLessThanOrEqual(stage.y + stage.height);
    }
  });
});

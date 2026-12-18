import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  CONFIG_TEXT,
  FRONT_TEXT,
  LAYOUT_TEXT,
  boxOf,
  elementById,
  numberAttribute,
  parseSvg,
  samplePath,
} from "./art.test-support.js";
import { monitorB8 } from "./definition.js";
import { deviceLayout } from "./layout.generated.js";

import type { ArtPoint } from "./art.test-support.js";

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

/** The element ids of B8-CTL-010. */
const SPEC_ELEMENT_IDS = [
  "display_area",
  "power_button",
  "power_led",
  "mains_led",
  "knob",
  "alarm_light_left",
  "alarm_light_right",
];

/** An element of B8-CTL-010: its shape and its bounding box in art units. */
interface SpecBox {
  readonly id: string;
  readonly shape: "rect" | "ellipse";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The geometry of B8-CTL-010: a `rect` as x, y, w, h and an `ellipse` by its bounding box (centre minus radius). */
const SPEC_BOXES: readonly SpecBox[] = [
  { id: "display_area", shape: "rect", x: 50, y: 84, width: 900, height: 720 },
  { id: "power_button", shape: "rect", x: 101.5, y: 843.5, width: 31, height: 31 },
  { id: "power_led", shape: "ellipse", x: 111, y: 852, width: 12, height: 14 },
  { id: "mains_led", shape: "rect", x: 148, y: 855, width: 14, height: 8 },
  { id: "knob", shape: "ellipse", x: 854, y: 822, width: 84, height: 84 },
  { id: "alarm_light_left", shape: "rect", x: 360, y: 0, width: 85, height: 25 },
  { id: "alarm_light_right", shape: "rect", x: 445, y: 0, width: 195, height: 25 },
];

/** Stage px per art unit (B8-CTL-011). */
const SCALE = 1153.85 / 1000;

/**
 * Where the art starts in the stage: the stage box is on a whole pixel (ADR 0026), the art on the
 * old absolute position, so it starts 0.08 px inside the box and ends 0.08 px past it.
 */
const ART_X_PX = 0.08;

/** The layout rounds to 0.01 px, so a derived value is compared with this tolerance. */
const ROUNDING_PX = 0.011;

function element(id: string): (typeof deviceLayout.elements)[keyof typeof deviceLayout.elements] {
  const found = Object.values(deviceLayout.elements).find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`No layout element ${id}`);
  }
  return found;
}

describe("MonitorB8 layout.svg", () => {
  it("B8-CTL-010 has the view box of the whole art and the front image over all of it", () => {
    const svg = LAYOUT.documentElement;
    expect(svg.getAttribute("viewBox")).toBe("0 0 1000 936");
    const image = elementById(LAYOUT, "image1");
    expect(image.tagName).toBe("image");
    expect(image.getAttribute("href")).toBe("device-front.svg");
    expect([0, 0, 1000, 936]).toEqual(
      ["x", "y", "width", "height"].map((name) => numberAttribute(image, name)),
    );
    expect(LAYOUT_TEXT).not.toContain("data:");
  });

  it("B8-CTL-010 has exactly the seven elements with their geometry in art units", () => {
    const ids = [...LAYOUT.querySelectorAll("[id]")].map((node) => node.id);
    expect(ids).toEqual(["image1", ...SPEC_ELEMENT_IDS]);
    for (const box of SPEC_BOXES) {
      const node = elementById(LAYOUT, box.id);
      expect(node.tagName, box.id).toBe(box.shape);
      const measured =
        box.shape === "ellipse"
          ? {
              x: numberAttribute(node, "cx") - numberAttribute(node, "rx"),
              y: numberAttribute(node, "cy") - numberAttribute(node, "ry"),
              width: 2 * numberAttribute(node, "rx"),
              height: 2 * numberAttribute(node, "ry"),
            }
          : {
              x: numberAttribute(node, "x"),
              y: numberAttribute(node, "y"),
              width: numberAttribute(node, "width"),
              height: numberAttribute(node, "height"),
            };
      expect(measured, box.id).toEqual({
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
      });
    }
  });

  it("B8-CTL-010 draws every element centred in its rectangle", () => {
    const led = elementById(LAYOUT, "power_led");
    const button = elementById(LAYOUT, "power_button");
    expect(numberAttribute(led, "cx")).toBe(
      numberAttribute(button, "x") + numberAttribute(button, "width") / 2,
    );
    expect(numberAttribute(led, "cy")).toBe(859);
    const mains = elementById(LAYOUT, "mains_led");
    expect(numberAttribute(mains, "x") + numberAttribute(mains, "width") / 2).toBe(155);
    expect(numberAttribute(mains, "y") + numberAttribute(mains, "height") / 2).toBe(859);
  });

  it("B8-CTL-010 has every control and indicator of the art centred in its layout element within 0.5 units", () => {
    const centreOfElement = (id: string): ArtPoint => {
      const box = SPEC_BOXES.find((candidate) => candidate.id === id);
      return {
        x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
        y: (box?.y ?? 0) + (box?.height ?? 0) / 2,
      };
    };
    const artCentre = (ids: readonly string[]): ArtPoint => {
      const box = boxOf(
        ids.flatMap((id) =>
          [...elementById(FRONT, id).querySelectorAll("path")].flatMap((path) =>
            samplePath(path.getAttribute("d") ?? ""),
          ),
        ),
      );
      return { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
    };
    const key = elementById(FRONT, "power-key");
    const knob = elementById(FRONT, "knob-base");
    const measured: Readonly<Record<string, ArtPoint>> = {
      power_led: artCentre(["power-symbol"]),
      mains_led: artCentre(["mains-indicator"]),
      power_button: {
        x: numberAttribute(key, "x") + numberAttribute(key, "width") / 2,
        y: numberAttribute(key, "y") + numberAttribute(key, "height") / 2,
      },
      knob: { x: numberAttribute(knob, "cx"), y: numberAttribute(knob, "cy") },
    };
    for (const [id, centre] of Object.entries(measured)) {
      expect(Math.abs(centre.x - centreOfElement(id).x), id).toBeLessThanOrEqual(0.5);
      expect(Math.abs(centre.y - centreOfElement(id).y), id).toBeLessThanOrEqual(0.5);
    }
  });

  it("B8-CTL-010 has the two alarm elements as the two halves of the lens of the art, split at x 445, as deep as the lens", () => {
    const lens = boxOf(samplePath(elementById(FRONT, "alarm-lens").getAttribute("d") ?? ""));
    const [left, right] = ["alarm_light_left", "alarm_light_right"].map((id) => {
      const node = elementById(LAYOUT, id);
      return {
        from: numberAttribute(node, "x"),
        to: numberAttribute(node, "x") + numberAttribute(node, "width"),
        depth: numberAttribute(node, "height"),
      };
    });
    expect(left?.from).toBe(lens.minX);
    expect(right?.to).toBe(lens.maxX);
    expect(left?.to).toBe(right?.from);
    expect(left?.to).toBe(445);
    expect(left?.depth).toBe(25);
    expect(right?.depth).toBe(25);
    expect(Math.abs(lens.maxY - 25)).toBeLessThan(0.1);
  });
});

describe("MonitorB8 layout configuration", () => {
  it("B8-CTL-012 declares exactly the ids of B8-CTL-010", () => {
    expect([...CONFIG.elements].sort()).toEqual([...SPEC_ELEMENT_IDS].sort());
    expect(CONFIG.svg).toBe("assets/layout.svg");
    expect(CONFIG.output).toBe("src/layout.generated.ts");
    expect(CONFIG.imageElementId).toBe("image1");
  });

  it("B8-CTL-012 generates a layout element for every declared id and no other", () => {
    expect(Object.keys(deviceLayout.elements).sort()).toEqual([...SPEC_ELEMENT_IDS].sort());
    for (const id of SPEC_ELEMENT_IDS) {
      expect(element(id).id).toBe(id);
    }
  });

  it("B8-CTL-011 makes the view box the stage: 1153.85 x 1080 stage px at the origin, which is the manifest stage", () => {
    expect(CONFIG.stage).toEqual({ x: 0, y: 0, width: 1153.85 });
    expect(CONFIG.centredInWidth).toBe(1920);
    const { stage, image } = deviceLayout;
    expect(stage).toEqual({ x: 0, y: 0, width: 1153.85, height: 1080 });
    // The stage box is on a whole pixel, 383, the art starts at 383.08 (ADR 0026).
    expect(image).toEqual({ ...stage, x: 0.08 });
    expect(monitorB8.manifest.stage).toEqual({ width: stage.width, height: stage.height });
  });

  it("B8-CTL-011 puts the screen at 1038.46 x 830.77 stage px at x 57.77, y 96.92", () => {
    const area = element("display_area");
    expect(area.shape).toBe("rect");
    expect(Math.abs(area.x - 57.77)).toBeLessThanOrEqual(ROUNDING_PX);
    expect(Math.abs(area.y - 96.92)).toBeLessThanOrEqual(ROUNDING_PX);
    expect(Math.abs(area.width - 1038.46)).toBeLessThanOrEqual(ROUNDING_PX);
    expect(Math.abs(area.height - 830.77)).toBeLessThanOrEqual(ROUNDING_PX);
    expect(area.width / 1280).toBeCloseTo(0.811301, 5);
    expect(area.height / 1024).toBeCloseTo(0.811301, 5);
    expect(SCALE).toBeCloseTo(1.15385, 5);
  });

  it("B8-CTL-012 derives every generated element from its art geometry", () => {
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

  it("B8-CTL-012 keeps every element inside the stage", () => {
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

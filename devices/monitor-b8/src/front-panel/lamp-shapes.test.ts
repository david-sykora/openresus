import { describe, expect, it } from "vitest";

import {
  FRONT_TEXT,
  boxOf,
  elementById,
  numberAttribute,
  parseSvg,
  samplePath,
} from "../art.test-support.js";
import { deviceLayout } from "../layout.generated.js";
import {
  ALARM_PROFILES,
  ART_VIEW_BOX,
  GLYPH_GLOW_OPACITY,
  GLYPH_GLOW_WIDTH,
  GLYPH_STROKE_WIDTH,
  LENS_EXTENT,
  LENS_PATH,
  MAINS_GLYPH_PATHS,
  POWER_SYMBOL_PATHS,
  lampViewBox,
  profileLevel,
  stagePxPerUnit,
} from "./lamp-shapes.js";

const FRONT = parseSvg(FRONT_TEXT);

/** The `d` attributes of the paths below an art element. */
function artPaths(id: string): readonly string[] {
  return [...elementById(FRONT, id).querySelectorAll("path")].map(
    (path) => path.getAttribute("d") ?? "",
  );
}

/** The numbers of a `viewBox` attribute value. */
function viewBoxNumbers(value: string): readonly number[] {
  return value.split(" ").map(Number);
}

describe("MonitorB8 lamp shapes", () => {
  it("B8-CTL-056 draws the lit power and mains glyphs with the very paths of the art", () => {
    expect(POWER_SYMBOL_PATHS).toEqual(artPaths("power-symbol"));
    expect(MAINS_GLYPH_PATHS).toEqual(artPaths("mains-indicator"));
  });

  it("B8-CTL-056 B8-CTL-004 draws the lit alarm light part in the crescent of the lens of the art", () => {
    expect(LENS_PATH).toBe(elementById(FRONT, "alarm-lens").getAttribute("d"));
    const box = boxOf(samplePath(LENS_PATH));
    expect([LENS_EXTENT.from, LENS_EXTENT.to]).toEqual([box.minX, box.maxX]);
  });

  it("B8-CTL-056 strokes a lit glyph 1.6 units wide over a glow of 3.6 units at 30 % opacity", () => {
    expect(GLYPH_STROKE_WIDTH).toBe(1.6);
    expect(GLYPH_GLOW_WIDTH).toBe(3.6);
    expect(GLYPH_GLOW_OPACITY).toBe(0.3);
    expect(numberAttribute(elementById(FRONT, "power-symbol"), "stroke-width")).toBe(
      GLYPH_STROKE_WIDTH,
    );
  });

  it("B8-CTL-056 holds the art view box as a constant equal to the art's", () => {
    const viewBox = FRONT.documentElement.getAttribute("viewBox");
    expect(viewBox).toBe(`0 0 ${String(ART_VIEW_BOX.width)} ${String(ART_VIEW_BOX.height)}`);
    expect(stagePxPerUnit()).toBeCloseTo(1.15385, 5);
  });

  it.each([
    [360, 0, 0],
    [375, 1, 0],
    [440, 1, 0],
    [445, 0.5, 0.5],
    [450, 0, 1],
    [625, 0, 1],
    [640, 0, 0],
  ])(
    "B8-CTL-056 the opacity profile at x %i is %f of the peak for the left part and %f for the right part",
    (x, left, right) => {
      expect(profileLevel("left", x)).toBeCloseTo(left, 10);
      expect(profileLevel("right", x)).toBeCloseTo(right, 10);
    },
  );

  it("B8-CTL-056 the opacity profile rises over 15 units at the lens ends, crosses over in 10 units at x 445 and is 0 outside the lens", () => {
    expect(profileLevel("left", 367.5)).toBeCloseTo(0.5, 10);
    expect(profileLevel("right", 632.5)).toBeCloseTo(0.5, 10);
    expect(profileLevel("left", 442.5)).toBeCloseTo(0.75, 10);
    expect(profileLevel("right", 442.5)).toBeCloseTo(0.25, 10);
    expect(profileLevel("left", 300)).toBe(0);
    expect(profileLevel("left", 700)).toBe(0);
    expect(profileLevel("right", 300)).toBe(0);
    expect(ALARM_PROFILES.left.map((knot) => knot.x)).toEqual([360, 375, 440, 450]);
    expect(ALARM_PROFILES.right.map((knot) => knot.x)).toEqual([440, 450, 625, 640]);
  });

  it("B8-CTL-056 the drawing of a lamp lies over its layout element: the view box is the element rectangle in art units within 0.01", () => {
    const power = viewBoxNumbers(lampViewBox(deviceLayout.elements.power_led));
    expect(power.map((value) => Math.round(value * 100) / 100)).toEqual([111, 852, 12, 14]);
    const [x = 0, y = 0, width = 0, height = 0] = viewBoxNumbers(
      lampViewBox(deviceLayout.elements.alarm_light_right),
    );
    expect(Math.abs(x - 445)).toBeLessThan(0.01);
    expect(Math.abs(y - 0)).toBeLessThan(0.01);
    expect(Math.abs(width - 195)).toBeLessThan(0.01);
    expect(Math.abs(height - 25)).toBeLessThan(0.01);
  });
});

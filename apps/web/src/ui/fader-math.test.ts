import { describe, expect, it } from "vitest";

import {
  clampToScale,
  fractionAtPoint,
  FADER_GLIDE_MS,
  fractionOfValue,
  snapToScale,
  valueAtPoint,
  valueForKey,
} from "./fader-math.js";

import type { FaderScale, TrackRect } from "./fader-math.js";

/** Heart rate: 0..300 in steps of 1, no decimals. */
const RATE: FaderScale = { min: 0, max: 300, step: 1, decimals: 0 };
/** Temperature: 20..45 in steps of 0.1, one decimal. */
const TEMPERATURE: FaderScale = { min: 20, max: 45, step: 0.1, decimals: 1 };

/** A vertical track of 200 px at x 10..50, y 100..300. */
const VERTICAL: TrackRect = { left: 10, top: 100, width: 40, height: 200 };
/** A horizontal track of 300 px at x 20..320, y 50..74. */
const HORIZONTAL: TrackRect = { left: 20, top: 50, width: 300, height: 24 };

describe("fader-math clamp and snap", () => {
  it("MX-01 clamps at the limits and one outside them (min, max, min-1, max+1)", () => {
    expect(clampToScale(RATE, 0)).toBe(0);
    expect(clampToScale(RATE, 300)).toBe(300);
    expect(clampToScale(RATE, -1)).toBe(0);
    expect(clampToScale(RATE, 301)).toBe(300);
    expect(clampToScale(RATE, 150)).toBe(150);
  });

  it("MX-01 gives the minimum for a broken range", () => {
    const broken: FaderScale = { min: 5, max: 5, step: 1, decimals: 0 };
    expect(clampToScale(broken, 9)).toBe(5);
    expect(fractionOfValue(broken, 5)).toBe(0);
    expect(snapToScale(broken, 7)).toBe(5);
  });

  it("MX-01 snaps to the nearest step from the minimum", () => {
    expect(snapToScale(RATE, 100.4)).toBe(100);
    expect(snapToScale(RATE, 100.6)).toBe(101);
    expect(snapToScale({ min: 3, max: 30, step: 5, decimals: 0 }, 11)).toBe(13);
  });

  it("MX-01 rounds to the decimal places so that a step of 0.1 stays clean", () => {
    expect(snapToScale(TEMPERATURE, 36.84)).toBe(36.8);
    expect(snapToScale(TEMPERATURE, 36.86)).toBe(36.9);
    expect(snapToScale(TEMPERATURE, 20.3)).toBe(20.3);
    expect(snapToScale(TEMPERATURE, 20 + 3 * 0.1)).toBe(20.3);
  });

  it("MX-01 clamps a snapped value at both limits", () => {
    expect(snapToScale(TEMPERATURE, 19)).toBe(20);
    expect(snapToScale(TEMPERATURE, 46)).toBe(45);
    // 10 is 2.5 steps of 4: it rounds up to 12 and the last clamp brings it back to 10.
    expect(snapToScale({ min: 0, max: 10, step: 4, decimals: 0 }, 10)).toBe(10);
    expect(snapToScale({ min: 0, max: 10, step: 4, decimals: 0 }, 9)).toBe(8);
  });

  it("MX-01 only clamps and rounds when the step is not positive", () => {
    const free: FaderScale = { min: 0, max: 10, step: 0, decimals: 1 };
    expect(snapToScale(free, 3.14159)).toBe(3.1);
    expect(snapToScale(free, 11)).toBe(10);
  });

  it("MX-01 treats negative decimals as none", () => {
    expect(snapToScale({ min: 0, max: 10, step: 1, decimals: -2 }, 4.4)).toBe(4);
  });
});

describe("fader-math fractions", () => {
  it("MX-01 gives the share of the range of a value", () => {
    expect(fractionOfValue(RATE, 0)).toBe(0);
    expect(fractionOfValue(RATE, 150)).toBe(0.5);
    expect(fractionOfValue(RATE, 300)).toBe(1);
    expect(fractionOfValue(RATE, -1)).toBe(0);
    expect(fractionOfValue(RATE, 301)).toBe(1);
  });

  it("MX-01 reads a vertical track from the bottom up", () => {
    expect(fractionAtPoint("vertical", VERTICAL, { x: 30, y: 300 })).toBe(0);
    expect(fractionAtPoint("vertical", VERTICAL, { x: 30, y: 200 })).toBe(0.5);
    expect(fractionAtPoint("vertical", VERTICAL, { x: 30, y: 100 })).toBe(1);
  });

  it("MX-01 clamps a point outside a vertical track", () => {
    expect(fractionAtPoint("vertical", VERTICAL, { x: 30, y: 301 })).toBe(0);
    expect(fractionAtPoint("vertical", VERTICAL, { x: 30, y: 99 })).toBe(1);
    expect(fractionAtPoint("vertical", VERTICAL, { x: -500, y: 150 })).toBe(0.75);
  });

  it("MX-01 reads a horizontal track from the left to the right and clamps outside it", () => {
    expect(fractionAtPoint("horizontal", HORIZONTAL, { x: 20, y: 60 })).toBe(0);
    expect(fractionAtPoint("horizontal", HORIZONTAL, { x: 170, y: 60 })).toBe(0.5);
    expect(fractionAtPoint("horizontal", HORIZONTAL, { x: 320, y: 60 })).toBe(1);
    expect(fractionAtPoint("horizontal", HORIZONTAL, { x: 19, y: 60 })).toBe(0);
    expect(fractionAtPoint("horizontal", HORIZONTAL, { x: 321, y: 60 })).toBe(1);
  });

  it("MX-01 gives 0 for a track without a size", () => {
    const flat: TrackRect = { left: 0, top: 0, width: 0, height: 0 };
    expect(fractionAtPoint("vertical", flat, { x: 5, y: 5 })).toBe(0);
    expect(fractionAtPoint("horizontal", flat, { x: 5, y: 5 })).toBe(0);
  });
});

describe("fader-math position to value", () => {
  it("MX-01 turns a point of a vertical track into a snapped value", () => {
    expect(valueAtPoint(RATE, "vertical", VERTICAL, { x: 30, y: 300 })).toBe(0);
    expect(valueAtPoint(RATE, "vertical", VERTICAL, { x: 30, y: 200 })).toBe(150);
    expect(valueAtPoint(RATE, "vertical", VERTICAL, { x: 30, y: 100 })).toBe(300);
    // 61 px above the bottom of 200 px is 91.5 of 300, which snaps to 92.
    expect(valueAtPoint(RATE, "vertical", VERTICAL, { x: 30, y: 239 })).toBe(92);
  });

  it("MX-01 turns a point of a horizontal track into a snapped value with decimals", () => {
    expect(valueAtPoint(TEMPERATURE, "horizontal", HORIZONTAL, { x: 20, y: 60 })).toBe(20);
    expect(valueAtPoint(TEMPERATURE, "horizontal", HORIZONTAL, { x: 320, y: 60 })).toBe(45);
    expect(valueAtPoint(TEMPERATURE, "horizontal", HORIZONTAL, { x: 170, y: 60 })).toBe(32.5);
  });

  it("MX-01 clamps a point beyond the ends to the limits", () => {
    expect(valueAtPoint(RATE, "vertical", VERTICAL, { x: 30, y: 900 })).toBe(0);
    expect(valueAtPoint(RATE, "vertical", VERTICAL, { x: 30, y: -900 })).toBe(300);
  });
});

describe("fader-math keys", () => {
  it("MX-01 moves one step with the arrows in both directions of both orientations", () => {
    expect(valueForKey(RATE, 10, "ArrowUp", 100)).toBe(101);
    expect(valueForKey(RATE, 10, "ArrowRight", 100)).toBe(101);
    expect(valueForKey(RATE, 10, "ArrowDown", 100)).toBe(99);
    expect(valueForKey(RATE, 10, "ArrowLeft", 100)).toBe(99);
    expect(valueForKey(TEMPERATURE, 1, "ArrowUp", 36.8)).toBe(36.9);
  });

  it("MX-01 moves one large step with PageUp and PageDown", () => {
    expect(valueForKey(RATE, 10, "PageUp", 100)).toBe(110);
    expect(valueForKey(RATE, 10, "PageDown", 100)).toBe(90);
  });

  it("MX-01 goes to the limits with Home and End", () => {
    expect(valueForKey(RATE, 10, "Home", 100)).toBe(0);
    expect(valueForKey(RATE, 10, "End", 100)).toBe(300);
  });

  it("MX-01 stays inside the range at the limits (min-1, max+1)", () => {
    expect(valueForKey(RATE, 10, "ArrowDown", 0)).toBe(0);
    expect(valueForKey(RATE, 10, "PageDown", 5)).toBe(0);
    expect(valueForKey(RATE, 10, "ArrowUp", 300)).toBe(300);
    expect(valueForKey(RATE, 10, "PageUp", 295)).toBe(300);
  });

  it("MX-01 ignores the keys it does not answer", () => {
    expect(valueForKey(RATE, 10, "a", 100)).toBeUndefined();
    expect(valueForKey(RATE, 10, "Enter", 100)).toBeUndefined();
  });
});

describe("fader-math target marker and glide", () => {
  it("MX-117 places the marker of a target by the fraction of the value: min, max and one step either side (1 unit and 0.1 unit)", () => {
    expect(fractionOfValue(RATE, RATE.min)).toBe(0);
    expect(fractionOfValue(RATE, RATE.min + 1)).toBeCloseTo(1 / 300, 10);
    expect(fractionOfValue(RATE, RATE.max - 1)).toBeCloseTo(299 / 300, 10);
    expect(fractionOfValue(RATE, RATE.max)).toBe(1);
    expect(fractionOfValue(TEMPERATURE, 20.1)).toBeCloseTo(0.1 / 25, 10);
    expect(fractionOfValue(TEMPERATURE, 44.9)).toBeCloseTo(24.9 / 25, 10);
    expect(fractionOfValue(TEMPERATURE, 19.9)).toBe(0);
    expect(fractionOfValue(TEMPERATURE, 45.1)).toBe(1);
  });

  it("MX-118 moves between two snapshots in the interval of the snapshots, 250 ms", () => {
    expect(FADER_GLIDE_MS).toBe(250);
  });
});

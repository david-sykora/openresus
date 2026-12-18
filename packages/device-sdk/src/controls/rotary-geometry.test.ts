import { describe, expect, it } from "vitest";

import {
  DEFAULT_CENTRE_RATIO,
  DETENT_DEGREES,
  angleOf,
  createDragTracker,
  isWithinRadius,
  shortestTurn,
} from "./rotary-geometry.js";

describe("angleOf", () => {
  it.each([
    [1, 0, 0],
    [0, 1, 90],
    [-1, 0, 180],
    [0, -1, -90],
    [1, 1, 45],
  ])("gives the clockwise screen angle of (%s, %s) as %s degrees", (dx, dy, expected) => {
    expect(angleOf(dx, dy)).toBeCloseTo(expected);
  });
});

describe("shortestTurn", () => {
  it.each([
    [0, 30, 30],
    [30, 0, -30],
    [170, -170, 20],
    [-170, 170, -20],
    [0, 180, 180],
    [0, -180, 180],
    [10, 10, 0],
  ])("turns from %s to %s degrees by %s", (from, to, expected) => {
    expect(shortestTurn(from, to)).toBeCloseTo(expected);
  });
});

describe("isWithinRadius", () => {
  it("includes the circle itself and excludes points outside", () => {
    expect(isWithinRadius(0, 0, 0)).toBe(true);
    expect(isWithinRadius(3, 4, 5)).toBe(true);
    expect(isWithinRadius(3, 4, 4.99)).toBe(false);
    expect(isWithinRadius(-5, 0, 5)).toBe(true);
  });
});

describe("createDragTracker", () => {
  it("L15-CTL-050 makes one detent per 30 degrees: 29 degrees none, 30 degrees one", () => {
    const tracker = createDragTracker();
    tracker.begin(0);
    expect(tracker.move(DETENT_DEGREES - 1)).toBe(0);
    expect(tracker.move(DETENT_DEGREES)).toBe(1);
  });

  it("L15-CTL-050 keeps the partial turn between moves", () => {
    const tracker = createDragTracker();
    tracker.begin(0);
    expect(tracker.move(20)).toBe(0);
    expect(tracker.move(40)).toBe(1);
    expect(tracker.move(55)).toBe(0);
    expect(tracker.move(70)).toBe(1);
  });

  it("L15-CTL-050 reports several detents of one big move and counts counter-clockwise as negative", () => {
    const tracker = createDragTracker();
    tracker.begin(0);
    expect(tracker.move(90)).toBe(3);
    expect(tracker.move(-60)).toBe(-5);
  });

  it("L15-CTL-050 lets turning back undo a partial turn", () => {
    const tracker = createDragTracker();
    tracker.begin(0);
    expect(tracker.move(25)).toBe(0);
    expect(tracker.move(0)).toBe(0);
    expect(tracker.move(25)).toBe(0);
  });

  it("L15-CTL-050 continues across the -180/180 boundary", () => {
    const tracker = createDragTracker();
    tracker.begin(165);
    expect(tracker.move(-165)).toBe(1);
  });

  it("reports nothing before begin and after end", () => {
    const tracker = createDragTracker();
    expect(tracker.isActive()).toBe(false);
    expect(tracker.move(90)).toBe(0);
    tracker.begin(0);
    expect(tracker.isActive()).toBe(true);
    tracker.end();
    expect(tracker.isActive()).toBe(false);
    expect(tracker.move(90)).toBe(0);
  });

  it("forgets the partial turn of an earlier drag", () => {
    const tracker = createDragTracker();
    tracker.begin(0);
    tracker.move(20);
    tracker.end();
    tracker.begin(0);
    expect(tracker.move(20)).toBe(0);
  });

  it("has a default press area of half the dial radius", () => {
    expect(DEFAULT_CENTRE_RATIO).toBe(0.5);
  });
});

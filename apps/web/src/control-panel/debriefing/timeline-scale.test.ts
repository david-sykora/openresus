import { describe, expect, it } from "vitest";

import { scaleOf } from "./timeline-scale.js";

import type { TimelineModel } from "./timeline-model.js";

const MODEL: TimelineModel = {
  lengthMs: 90_000,
  rhythms: [],
  cpr: [],
  shocks: [],
  drugs: [],
  roscMs: undefined,
  phases: [],
  overrides: [],
};

describe("CR-26 scaleOf", () => {
  it("CR-26 fills the width the card has, one unit per pixel", () => {
    expect(scaleOf(MODEL, 1000).width).toBeCloseTo(1000, 5);
    expect(scaleOf(MODEL, 1400).width).toBeCloseTo(1400, 5);
  });

  it("CR-26 is at least 300 wide while the card is narrower or not measured", () => {
    expect(scaleOf(MODEL, 200).width).toBeCloseTo(300, 5);
    expect(scaleOf(MODEL, 0).width).toBeCloseTo(300, 5);
  });

  it("CR-26 gives a tick to every whole minute of the run, not to the part after it", () => {
    expect(scaleOf(MODEL, 800).ticks).toBe(1);
    expect(scaleOf({ ...MODEL, lengthMs: 120_000 }, 800).ticks).toBe(2);
    expect(scaleOf(MODEL, 800).minutes).toBe(2);
  });

  it("CR-26 keeps 56 units a minute for a long run, which scrolls sideways", () => {
    const long = scaleOf({ ...MODEL, lengthMs: 30 * 60_000 }, 800);
    expect(long.x(60_000) - long.x(0)).toBeCloseTo(56, 5);
    expect(long.width).toBeGreaterThan(800);
  });

  it("CR-26 widens the drawing so that the label of a late drug is whole", () => {
    const late: TimelineModel = { ...MODEL, drugs: [{ atMs: 89_000, name: "Amiodarone" }] };
    const scale = scaleOf(late, 600);
    expect(scale.width).toBeGreaterThanOrEqual(scale.x(89_000) + 9 + "Amiodarone".length * 6.5);
  });
});

import { describe, expect, it } from "vitest";

import { hermiteValue } from "./hermite-segment.js";

import type { HermiteSegment } from "./hermite-segment.js";

describe("cubic Hermite segments of the breath and pulse shapes", () => {
  const s: HermiteSegment = {
    startMs: 100,
    endMs: 300,
    from: { value: 2, slope: 0 },
    to: { value: 6, slope: 0 },
  };

  it("passes through both knots", () => {
    expect(hermiteValue(s, 100)).toBeCloseTo(2, 12);
    expect(hermiteValue(s, 300)).toBeCloseTo(6, 12);
    expect(hermiteValue(s, 200)).toBeCloseTo(4, 12);
  });

  it("is flat at both knots when their slopes are 0 and monotone between them", () => {
    const values = Array.from({ length: 201 }, (_, ms) => hermiteValue(s, 100 + ms));

    expect(values[1] ?? 0).toBeLessThan(2.001);
    expect(values[199] ?? 0).toBeGreaterThan(5.999);
    expect(values.every((value, index) => index === 0 || value >= (values[index - 1] ?? 0))).toBe(
      true,
    );
  });

  it("is a straight line when both slopes are the slope of the line", () => {
    const line: HermiteSegment = {
      startMs: 0,
      endMs: 50,
      from: { value: 1, slope: -0.02 },
      to: { value: 0, slope: -0.02 },
    };

    for (const timeMs of [0, 10, 25, 40, 50]) {
      expect(hermiteValue(line, timeMs)).toBeCloseTo(1 - 0.02 * timeMs, 12);
    }
  });

  it("leaves a knot with the slope of that knot", () => {
    const sloped: HermiteSegment = {
      startMs: 0,
      endMs: 100,
      from: { value: 0, slope: 0.05 },
      to: { value: 10, slope: 0 },
    };

    expect((hermiteValue(sloped, 0.01) - hermiteValue(sloped, 0)) / 0.01).toBeCloseTo(0.05, 3);
  });
});

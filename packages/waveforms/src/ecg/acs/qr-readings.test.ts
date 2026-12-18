import { describe, expect, it } from "vitest";

import { DIP_MM, qrsDipHighMm } from "./qr-readings.test-support.js";

import type { QrsSpan } from "../measure/beat-measures.test-support.js";

/**
 * AM-01: the reading that tells a QS complex whose QRS minimum comes first after the -0.5 mm crossing from a W. A span holds the signal minus
 * the baseline in millivolts (0.1 mV is 1 mm).
 */

function spanOf(valuesMm: readonly number[]): QrsSpan {
  return {
    values: valuesMm.map((value) => value / 10),
    timesMs: valuesMm.map((_, index) => index * 2),
  };
}

describe("AM-01 qrsDipHighMm", () => {
  it("AM-01 reads the dip at -0.5 mm", () => {
    expect(DIP_MM).toBe(-0.5);
  });

  it("AM-01 is the first value at or below -0.5 mm for a signal that falls to its minimum without rising", () => {
    expect(qrsDipHighMm(spanOf([0, -0.2, -0.5, -2, -6, -10, -4]))).toBeCloseTo(-0.5, 9);
    expect(qrsDipHighMm(spanOf([0, -0.2, -0.7, -2, -6, -10, -4]))).toBeCloseTo(-0.7, 9);
  });

  it("AM-01 is above -0.5 mm for a W: a dip that returns above -0.5 mm before the minimum", () => {
    const high = qrsDipHighMm(spanOf([0, -1, -3, -0.2, -2, -8, -12, -4]));

    expect(high).toBeCloseTo(-0.2, 9);
  });

  it("AM-01 stays below -0.5 mm for a notch that does not return to -0.5 mm", () => {
    const high = qrsDipHighMm(spanOf([0, -1, -3, -0.8, -2, -8, -12, -4]));

    expect(high).toBeCloseTo(-0.8, 9);
    expect(high).toBeLessThanOrEqual(DIP_MM);
  });

  it("AM-01 ignores a rise after the minimum: the S wave ends above the dip", () => {
    expect(qrsDipHighMm(spanOf([0, -2, -8, -3, 2, 4]))).toBeCloseTo(-2, 9);
  });

  it("AM-01 ends the range at the lowest sample: a shallower second dip after the deepest one is not a W", () => {
    const high = qrsDipHighMm(spanOf([0, -3, -6, -0.2, -2, -4, -1, 0]));

    expect(high).toBeCloseTo(-3, 9);
    expect(high).toBeLessThanOrEqual(DIP_MM);
  });

  it("AM-01 sees a second dip that is deeper than the first: the minimum lies after the return", () => {
    expect(qrsDipHighMm(spanOf([0, -3, -0.2, -2, -6, -1, 0]))).toBeCloseTo(-0.2, 9);
  });

  it("AM-01 gives null for a signal that never reaches -0.5 mm and for an empty span", () => {
    expect(qrsDipHighMm(spanOf([0, -0.4, 3, 8, -0.3]))).toBeNull();
    expect(qrsDipHighMm(spanOf([]))).toBeNull();
  });

  it("AM-01 is the value itself for a span whose first sample is its minimum", () => {
    expect(qrsDipHighMm(spanOf([-4, -1, 3]))).toBeCloseTo(-4, 9);
  });
});

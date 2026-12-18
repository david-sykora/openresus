import { describe, expect, it } from "vitest";

import { BACKGROUND, PX_PER_MM, TRACE, createPaper, drawTrace } from "./strip-raster.js";

import type { GrayImage } from "./png-encoder.js";

function darkRowRange(image: GrayImage): readonly [number, number] {
  const rows: number[] = [];
  for (let row = 0; row < image.height; row += 1) {
    const slice = image.pixels.subarray(row * image.width, (row + 1) * image.width);
    if (slice.some((value) => value === TRACE)) {
      rows.push(row);
    }
  }
  return [Math.min(...rows), Math.max(...rows)];
}

function spanOf(mmPerUnit: number | undefined): number {
  const image = createPaper({ widthMm: 50, heightMm: 60 });
  drawTrace(image, {
    samples: Float32Array.from([0, 1, 0, 1, 0]),
    sampleRateHz: 5,
    leftMm: 0,
    baselineMm: 40,
    ...(mmPerUnit === undefined ? {} : { mmPerUnit }),
  });
  const [first, last] = darkRowRange(image);
  return last - first;
}

describe("scale of a trace", () => {
  it("draws a unit of the samples 10 mm high when no scale is given (the ECG gain)", () => {
    expect(spanOf(undefined)).toBeGreaterThanOrEqual(10 * PX_PER_MM);
    expect(spanOf(undefined)).toBeLessThanOrEqual(10 * PX_PER_MM + 3);
  });

  it("draws a unit of the samples as high as the scale of the trace says", () => {
    expect(spanOf(2)).toBeGreaterThanOrEqual(2 * PX_PER_MM);
    expect(spanOf(2)).toBeLessThanOrEqual(2 * PX_PER_MM + 3);
    expect(spanOf(20)).toBeGreaterThanOrEqual(20 * PX_PER_MM);
    expect(spanOf(20)).toBeLessThanOrEqual(20 * PX_PER_MM + 3);
  });

  it("leaves the paper white outside the line", () => {
    const image = createPaper({ widthMm: 50, heightMm: 60 });

    expect(image.pixels.every((value) => value !== TRACE)).toBe(true);
    expect(image.pixels.some((value) => value === BACKGROUND)).toBe(true);
  });
});

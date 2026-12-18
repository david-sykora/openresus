import { describe, expect, it } from "vitest";

import {
  BACKGROUND,
  MAJOR_GRID,
  MINOR_GRID,
  MM_PER_MV,
  PX_PER_MM,
  SECOND_MARK,
  TRACE,
  createPaper,
  drawTrace,
} from "./strip-raster.js";

import type { GrayImage } from "./png-encoder.js";

function pixel(image: GrayImage, column: number, row: number): number {
  return image.pixels.at(row * image.width + column) ?? Number.NaN;
}

describe("paper", () => {
  const paper = createPaper({ widthMm: 50, heightMm: 30 });

  it("has four pixels per millimetre", () => {
    expect(paper.width).toBe(50 * PX_PER_MM);
    expect(paper.height).toBe(30 * PX_PER_MM);
    expect(paper.pixels).toHaveLength(paper.width * paper.height);
  });

  it("draws a thin line every millimetre, heavier every 5 mm and every second (25 mm)", () => {
    const row = 2 * PX_PER_MM + 1;

    expect(pixel(paper, 1 * PX_PER_MM, row)).toBe(MINOR_GRID);
    expect(pixel(paper, 5 * PX_PER_MM, row)).toBe(MAJOR_GRID);
    expect(pixel(paper, 10 * PX_PER_MM, row)).toBe(MAJOR_GRID);
    expect(pixel(paper, 25 * PX_PER_MM, row)).toBe(SECOND_MARK);
  });

  it("leaves the space between the lines white", () => {
    expect(pixel(paper, 6, 6)).toBe(BACKGROUND);
  });

  it("draws the horizontal lines the same way", () => {
    const column = 2 * PX_PER_MM + 1;

    expect(pixel(paper, column, 1 * PX_PER_MM)).toBe(MINOR_GRID);
    expect(pixel(paper, column, 5 * PX_PER_MM)).toBe(MAJOR_GRID);
  });
});

describe("trace", () => {
  function traced(samples: readonly number[]): GrayImage {
    const image = createPaper({ widthMm: 100, heightMm: 40 });
    drawTrace(image, {
      samples: Float32Array.from(samples),
      sampleRateHz: 250,
      leftMm: 10,
      baselineMm: 20,
    });
    return image;
  }

  it("puts zero millivolts on the baseline", () => {
    const image = traced([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

    expect(pixel(image, 10 * PX_PER_MM + 4, 20 * PX_PER_MM)).toBe(TRACE);
  });

  it("moves 10 mm up for 1 mV", () => {
    const image = traced([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);

    expect(pixel(image, 10 * PX_PER_MM + 4, (20 - MM_PER_MV) * PX_PER_MM)).toBe(TRACE);
    expect(pixel(image, 10 * PX_PER_MM + 4, 20 * PX_PER_MM)).not.toBe(TRACE);
  });

  it("moves 25 mm per second to the right: 250 samples fill 25 mm", () => {
    const samples = Array.from({ length: 251 }, () => 0);
    const image = traced(samples);

    expect(pixel(image, (10 + 25) * PX_PER_MM - 2, 20 * PX_PER_MM)).toBe(TRACE);
    expect(pixel(image, (10 + 25) * PX_PER_MM + 6, 20 * PX_PER_MM)).not.toBe(TRACE);
    expect(pixel(image, 10 * PX_PER_MM - 4, 20 * PX_PER_MM)).not.toBe(TRACE);
  });

  it("joins consecutive samples with a connected line", () => {
    const image = traced([0, 0, 1, 1]);
    const column = 10 * PX_PER_MM;
    const darkRows = Array.from({ length: image.height }, (_, row) =>
      pixel(image, column, row),
    ).filter((value) => value === TRACE);

    expect(darkRows.length).toBeGreaterThan(30);
  });

  it("clips what leaves the picture instead of failing", () => {
    expect(() => traced([50, -50, 99, -99])).not.toThrow();
    const image = traced([50, -50, 50]);

    expect(image.pixels.some((value) => value === TRACE)).toBe(true);
  });

  it("draws nothing for no samples", () => {
    const image = traced([]);

    expect(image.pixels.every((value) => value !== TRACE)).toBe(true);
  });
});

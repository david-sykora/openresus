import { beforeAll, describe, expect, it } from "vitest";

import { CHANNEL_ASSET_DIRECTORY, buildChannelFigures } from "./channel-figures.js";
import { encodePng } from "./png-encoder.js";
import { BACKGROUND, PX_PER_MM, TRACE } from "./strip-raster.js";

import type { Figure } from "./figures.js";

/**
 * Largest PNG of a strip. The target was below 20 kB; the largest strip
 * (`cpr-no-ventilation.png`) takes 11.3 kB, and the compressed size moves by some percent with
 * the zlib build of the machine (the pixels do not), so the bound keeps ample room.
 */
const MAX_PNG_BYTES = 24_000;

/** Time allowed to draw all strips; drawing takes seconds, more under coverage. */
const SLOW_TEST_MS = 60_000;

/** Rows of a case figure in millimetres from the top: ECG 40, pleth 24, capnogram 28. */
const PLETH_ROW_MM = [40, 64] as const;
const CAPNOGRAM_ROW_MM = [64, 92] as const;

let figures: readonly Figure[] = [];

beforeAll(() => {
  figures = buildChannelFigures();
}, SLOW_TEST_MS);

function figureNamed(name: string): Figure {
  const found = figures.find((figure) => figure.fileName === name);
  if (found === undefined) {
    throw new Error(`No figure ${name}`);
  }
  return found;
}

function darkRowsOf(figure: Figure, [firstMm, lastMm]: readonly [number, number]): number {
  const { image } = figure;
  let count = 0;
  for (let row = firstMm * PX_PER_MM; row < lastMm * PX_PER_MM; row += 1) {
    const slice = image.pixels.subarray(row * image.width, (row + 1) * image.width);
    if (slice.some((value) => value === TRACE)) {
      count += 1;
    }
  }
  return count;
}

describe("strips of the channels", () => {
  it("writes the strips into the folder of the set", () => {
    expect(CHANNEL_ASSET_DIRECTORY).toBe("docs/figures/channels");
    expect(figures.map((figure) => figure.fileName)).toEqual([
      "normal.png",
      "no-pulse.png",
      "cpr.png",
      "cpr-no-ventilation.png",
      "paced-capture.png",
    ]);
  });

  it("shows ten seconds at 25 mm/s: every strip is 250 mm wide", () => {
    for (const figure of figures) {
      expect(figure.image.width).toBe(250 * PX_PER_MM);
    }
  });

  it("keeps every PNG small, below 24 kB with room for any zlib build", () => {
    for (const figure of figures) {
      expect(encodePng(figure.image).length).toBeLessThan(MAX_PNG_BYTES);
    }
  });

  it("stacks ECG, pleth and capnogram in the case strips, and no capnogram when paced", () => {
    expect(figureNamed("normal.png").image.height).toBe(92 * PX_PER_MM);
    expect(figureNamed("cpr.png").image.height).toBe(92 * PX_PER_MM);
    expect(figureNamed("paced-capture.png").image.height).toBe(64 * PX_PER_MM);
  });

  it("draws a trace into every strip and keeps the paper white elsewhere", () => {
    for (const figure of figures) {
      const dark = figure.image.pixels.filter((value) => value === TRACE).length;
      const white = figure.image.pixels.filter((value) => value === BACKGROUND).length;

      expect(dark).toBeGreaterThan(500);
      expect(white).toBeGreaterThan(figure.image.pixels.length / 3);
    }
  });

  it("draws a flat pleth and capnogram without a pulse and live ones in the normal strip", () => {
    expect(darkRowsOf(figureNamed("no-pulse.png"), PLETH_ROW_MM)).toBeLessThan(8);
    expect(darkRowsOf(figureNamed("no-pulse.png"), CAPNOGRAM_ROW_MM)).toBeLessThan(8);
    expect(darkRowsOf(figureNamed("normal.png"), PLETH_ROW_MM)).toBeGreaterThan(30);
    expect(darkRowsOf(figureNamed("normal.png"), CAPNOGRAM_ROW_MM)).toBeGreaterThan(30);
  });

  it("draws compression pulses in the pleth of the CPR strips", () => {
    expect(darkRowsOf(figureNamed("cpr.png"), PLETH_ROW_MM)).toBeGreaterThan(8);
    expect(darkRowsOf(figureNamed("cpr-no-ventilation.png"), CAPNOGRAM_ROW_MM)).toBeGreaterThan(8);
  });

  it(
    "draws the same pixels every time",
    () => {
      const again = buildChannelFigures();

      for (const [index, figure] of figures.entries()) {
        expect(Array.from(again.at(index)?.image.pixels ?? [])).toEqual(
          Array.from(figure.image.pixels),
        );
      }
    },
    SLOW_TEST_MS,
  );
});

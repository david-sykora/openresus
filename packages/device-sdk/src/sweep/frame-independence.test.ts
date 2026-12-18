import { describe, expect, it } from "vitest";

import {
  UNIT_FACTORS,
  createTestConfig,
  evenFrames,
  flatSampler,
  markerSourceOf,
  renderFrames,
} from "./sweep-fixtures.test-support.js";

import type { SweepConfig, SweepGlyph, SweepMarker } from "./sweep-types.js";

/** Origin 1000 ms, sweep 4000 ms: 6500 ms is 1.375 sweeps in, the write point at x = 75 of the second sweep. */
const ORIGIN = 1000;
const END = ORIGIN + 5500;

describe("frame timing independence", () => {
  it("two frame schedules that end at the same time give identical pixels", () => {
    const config = createTestConfig();
    const smooth = renderFrames(config, evenFrames(ORIGIN, END, 16));
    const irregular = renderFrames(config, [
      ORIGIN,
      ORIGIN + 3,
      ORIGIN + 250,
      ORIGIN + 251,
      ORIGIN + 1800,
      ORIGIN + 3100,
      ORIGIN + 3103,
      ORIGIN + 3990,
      ORIGIN + 4001,
      END,
    ]);
    expect(irregular.rows()).toEqual(smooth.rows());
    expect(smooth.count()).toBeGreaterThan(200);
  });

  it("a schedule with one frame per sample gives the same pixels as one with a few frames", () => {
    const config = createTestConfig();
    const everySample = renderFrames(config, evenFrames(ORIGIN, END, 4));
    const fewFrames = renderFrames(config, [ORIGIN, ORIGIN + 2000, END]);
    expect(fewFrames.rows()).toEqual(everySample.rows());
  });

  it("a long jump (a hidden tab) redraws the sweep to the same pixels as drawing it frame by frame", () => {
    const config = createTestConfig();
    const gradual = renderFrames(config, evenFrames(ORIGIN, END, 16));
    const jumped = renderFrames(config, [ORIGIN, END]);
    expect(jumped.rows()).toEqual(gradual.rows());
  });

  it("the first frame at a late time draws the same pixels as a run from the origin", () => {
    const config = createTestConfig();
    const fromOrigin = renderFrames(config, evenFrames(ORIGIN, END, 16));
    const late = renderFrames(config, [END]);
    expect(late.rows()).toEqual(fromOrigin.rows());
  });

  it("holds across the wrap-around with the write point near the right edge", () => {
    const config = createTestConfig();
    const end = ORIGIN + 3950;
    expect(renderFrames(config, [ORIGIN, ORIGIN + 3000, end]).rows()).toEqual(
      renderFrames(config, evenFrames(ORIGIN, end, 10)).rows(),
    );
  });

  it("holds when the gap is wider than the distance between frames and the sweep is steep", () => {
    const config = createTestConfig({
      mapping: { gainPxPerUnit: 400, baselineY: 30, minY: 2, maxY: 58 },
      eraseGapPx: 10,
    });
    const times = [ORIGIN, ORIGIN + 1234, ORIGIN + 2500, ORIGIN + 6001];
    expect(renderFrames(config, times).rows()).toEqual(
      renderFrames(config, evenFrames(ORIGIN, ORIGIN + 6001, 7)).rows(),
    );
  });
});

/** Glyphs of every kind and of widths up to just below the erase gap (8 px), so that some reach into it. */
const GLYPHS: readonly SweepGlyph[] = [
  { kind: "triangleDown", widthPx: 6, heightPx: 5, offsetAboveTracePx: 2 },
  { kind: "verticalLine", heightPx: 12, centredOnTrace: false },
  { kind: "bar", widthPx: 15, heightPx: 3 },
  { kind: "verticalLine", heightPx: 9, centredOnTrace: true },
  { kind: "triangleDown", widthPx: 15, heightPx: 6, offsetAboveTracePx: 0 },
  { kind: "bar", widthPx: 8, heightPx: 2 },
];

/** Markers (white and red, the trace is green) 137 ms apart plus a slow drift (about 6.9 px), over two and a half sweeps, on and off the sample grid. */
const MARKERS: readonly SweepMarker[] = Array.from({ length: 70 }, (_unused, index) => ({
  atMs: ORIGIN + 137 * index + ((index * index) % 53) + (index % 3),
  glyph: GLYPHS[index % GLYPHS.length] ?? GLYPHS[0] ?? { kind: "bar", widthPx: 1, heightPx: 1 },
  colour: index % 2 === 0 ? "#ffffff" : "#ff0000",
}));

function markedConfig(overrides: Partial<SweepConfig> = {}): SweepConfig {
  return createTestConfig({ markers: markerSourceOf(MARKERS), ...overrides });
}

const IRREGULAR_GAPS = [3, 250, 1, 1549, 1300, 3, 887, 11, 3, 4, 90, 2000];

function irregularFrames(end: number): readonly number[] {
  const times = [ORIGIN];
  for (const gap of IRREGULAR_GAPS) {
    const next = (times.at(-1) ?? ORIGIN) + gap;
    if (next >= end) {
      break;
    }
    times.push(next);
  }
  times.push(end);
  return times;
}

/** Session times that end in different places: a glyph in the gap, just after a wrap, a late sweep. */
const END_TIMES = [
  ORIGIN + 1500,
  ORIGIN + 2003,
  ORIGIN + 3990,
  ORIGIN + 4003,
  ORIGIN + 4060,
  ORIGIN + 5500,
  ORIGIN + 6111,
  ORIGIN + 8007,
  ORIGIN + 8021,
];

describe("marker frame independence", () => {
  it.each(END_TIMES)("30, 60 and 144 frames per second leave the same pixels at %d ms", (end) => {
    const config = markedConfig();
    const reference = renderFrames(config, evenFrames(ORIGIN, end, 1000 / 144));
    expect(renderFrames(config, evenFrames(ORIGIN, end, 1000 / 60)).colourRows()).toEqual(
      reference.colourRows(),
    );
    expect(renderFrames(config, evenFrames(ORIGIN, end, 1000 / 30)).colourRows()).toEqual(
      reference.colourRows(),
    );
    expect(reference.count()).toBeGreaterThan(200);
  });

  it.each(END_TIMES)("irregular frame gaps leave the same pixels at %d ms", (end) => {
    const config = markedConfig();
    expect(renderFrames(config, irregularFrames(end)).colourRows()).toEqual(
      renderFrames(config, evenFrames(ORIGIN, end, 1000 / 60)).colourRows(),
    );
  });

  it.each(END_TIMES)(
    "a jump, or a first frame at a late time, leaves the same pixels at %d ms",
    (end) => {
      const config = markedConfig();
      const gradual = renderFrames(config, evenFrames(ORIGIN, end, 1000 / 60)).colourRows();
      expect(renderFrames(config, [ORIGIN, end]).colourRows()).toEqual(gradual);
      expect(renderFrames(config, [end]).colourRows()).toEqual(gradual);
    },
  );

  it("markers add pixels to the trace of the same channel", () => {
    const end = ORIGIN + 5500;
    const plain = renderFrames(createTestConfig(), evenFrames(ORIGIN, end, 16));
    const marked = renderFrames(markedConfig(), evenFrames(ORIGIN, end, 16));
    expect(marked.count()).toBeGreaterThan(plain.count() + 100);
  });

  it("a glyph over the trace is on top of it whatever the frame rate", () => {
    const end = ORIGIN + 4000;
    const bar: SweepMarker = {
      atMs: ORIGIN + 2000,
      glyph: { kind: "bar", widthPx: 8, heightPx: 3 },
      colour: "#ffffff",
    };
    const config = markedConfig({ markers: markerSourceOf([bar]), sample: flatSampler });
    for (const step of [1000 / 144, 1000 / 60, 1000 / 30, 250]) {
      const rows = renderFrames(config, evenFrames(ORIGIN, end, step), UNIT_FACTORS).colourRows();
      // The bar is 8 px wide around column 100 over the trace (rows 29 and 30): the marker's colour on top.
      expect(rows[29]?.slice(96, 104)).toBe("22222222");
      expect(rows[29]?.slice(90, 96)).toBe("111111");
    }
  });

  it.each(END_TIMES)(
    "frames just under the width of a sweep apart leave the same pixels at %d ms",
    (end) => {
      // With markers the limit for an incremental frame is lower than without (the glyphs lie behind the head).
      const config = markedConfig();
      const gradual = renderFrames(config, evenFrames(ORIGIN, end, 1000 / 60)).colourRows();
      const coarse = [ORIGIN];
      for (let time = ORIGIN + 3400; time < end; time += 3400) {
        coarse.push(time);
      }
      coarse.push(end);
      expect(renderFrames(config, coarse).colourRows()).toEqual(gradual);
    },
  );
});

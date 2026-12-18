import { beforeAll, describe, expect, it } from "vitest";

import { ASSET_DIRECTORY, buildFigures } from "./figures.js";
import { encodePng } from "./png-encoder.js";
import { catalogueRhythms } from "./rhythms.js";
import { BACKGROUND, PX_PER_MM, TRACE } from "./strip-raster.js";

import type { Figure } from "./figures.js";

const MAX_PNG_BYTES = 150_000;

let figures: readonly Figure[] = [];

beforeAll(() => {
  figures = buildFigures();
});

function figureNamed(name: string): Figure {
  const found = figures.find((figure) => figure.fileName === name);
  if (found === undefined) {
    throw new Error(`No figure ${name}`);
  }
  return found;
}

function darkRowsOf(figure: Figure, firstMm: number, lastMm: number): number {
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

describe("figures", () => {
  it("shows a strip for every catalogue rhythm", () => {
    const names = new Set(figures.map((figure) => figure.fileName));

    for (const rhythm of catalogueRhythms()) {
      expect(names.has(`${rhythm.id}.png`)).toBe(true);
    }
  });

  it("adds the overlay and rhythm change pictures", () => {
    for (const name of [
      "overlay-cpr.png",
      "overlay-motion-mains.png",
      "overlay-pacing.png",
      "change-sinus-to-vt.png",
      "change-vf-to-sinus-shock.png",
    ]) {
      expect(figures.some((figure) => figure.fileName === name)).toBe(true);
    }
  });

  it("names every file uniquely inside the asset folder", () => {
    expect(new Set(figures.map((figure) => figure.fileName)).size).toBe(figures.length);
    expect(ASSET_DIRECTORY).toBe("docs/figures/lead-ii");
    expect(figures.every((figure) => /^[a-z0-9-]+\.png$/u.test(figure.fileName))).toBe(true);
  });

  it("shows ten seconds at 25 mm/s: a strip is 250 mm wide", () => {
    for (const figure of figures) {
      expect(figure.image.width).toBe(250 * PX_PER_MM);
    }
  });

  it("keeps every PNG far below 150 kB", () => {
    for (const figure of figures) {
      expect(encodePng(figure.image).length).toBeLessThan(MAX_PNG_BYTES);
    }
  });

  it("stacks one 45 mm row per rhythm of the overlay and change pictures", () => {
    expect(figureNamed("sinus.png").image.height).toBe(45 * PX_PER_MM);
    expect(figureNamed("overlay-cpr.png").image.height).toBe(3 * 45 * PX_PER_MM);
    expect(figureNamed("overlay-motion-mains.png").image.height).toBe(4 * 45 * PX_PER_MM);
    expect(figureNamed("overlay-pacing.png").image.height).toBe(3 * 45 * PX_PER_MM);
    expect(figureNamed("change-sinus-to-vt.png").image.height).toBe(45 * PX_PER_MM);
  });

  it("draws a trace into every strip and keeps the paper white elsewhere", () => {
    for (const figure of figures) {
      const dark = figure.image.pixels.filter((value) => value === TRACE).length;
      const white = figure.image.pixels.filter((value) => value === BACKGROUND).length;

      expect(dark).toBeGreaterThan(500);
      expect(white).toBeGreaterThan(figure.image.pixels.length / 3);
    }
  });

  it("draws asystole as a nearly flat line", () => {
    const flat = figureNamed("asystole.png");
    const busy = figureNamed("vf-coarse.png");

    expect(darkRowsOf(flat, 0, 45)).toBeLessThan(8);
    expect(darkRowsOf(busy, 0, 45)).toBeGreaterThan(30);
  });
});

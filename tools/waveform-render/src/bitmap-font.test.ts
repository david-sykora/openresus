import { describe, expect, it } from "vitest";

import { GLYPH_HEIGHT, GLYPH_WIDTH, drawText, textWidthPx } from "./bitmap-font.js";
import { BACKGROUND, TRACE } from "./strip-raster.js";

import type { GrayImage } from "./png-encoder.js";

function blank(width: number, height: number): GrayImage {
  return { width, height, pixels: new Uint8Array(width * height).fill(BACKGROUND) };
}

function lit(image: GrayImage): readonly (readonly [number, number])[] {
  const found: (readonly [number, number])[] = [];
  for (let row = 0; row < image.height; row += 1) {
    for (let column = 0; column < image.width; column += 1) {
      if (image.pixels.at(row * image.width + column) === TRACE) {
        found.push([column, row]);
      }
    }
  }
  return found;
}

describe("bitmap font", () => {
  it("draws a 5 x 7 glyph: the letter I as a bar with two serifs", () => {
    const image = blank(8, 9);

    drawText(image, "I", 1, 1, 1);

    expect(GLYPH_WIDTH).toBe(5);
    expect(GLYPH_HEIGHT).toBe(7);
    expect(lit(image)).toEqual([
      [2, 1],
      [3, 1],
      [4, 1],
      [3, 2],
      [3, 3],
      [3, 4],
      [3, 5],
      [3, 6],
      [2, 7],
      [3, 7],
      [4, 7],
    ]);
  });

  it("magnifies every glyph pixel to a square and leaves one empty column between glyphs", () => {
    const image = blank(40, 20);

    drawText(image, "II", 0, 0, 2);

    expect(textWidthPx("II", 2)).toBe(22);
    expect(textWidthPx("", 2)).toBe(0);
    const columns = new Set(lit(image).map(([column]) => column));
    // The bar of the first I spans the columns 2 to 7, the second glyph starts at column 12: its bar spans 14 to 19.
    expect(Math.max(...columns)).toBe(19);
    expect(columns.has(5)).toBe(true);
    expect(columns.has(10)).toBe(false);
    expect(lit(image).some(([column, row]) => column === 6 && row === 0)).toBe(true);
    expect(lit(image).some(([column, row]) => column === 7 && row === 1)).toBe(true);
  });

  it("knows the characters of lead names and rhythm ids and draws a space as a gap", () => {
    const image = blank(400, 20);

    drawText(image, "aVR V1 V6 BUNDLE-BRANCH-BLOCK 0123456789 JKQWXYZ ST 4.5", 0, 0, 1);

    expect(lit(image).length).toBeGreaterThan(300);
  });

  it("draws a full stop as a small square in the two bottom rows, for the numbers of a pathology", () => {
    const image = blank(10, 10);

    drawText(image, ".", 0, 0, 1);

    expect(lit(image)).toEqual([
      [1, 5],
      [2, 5],
      [1, 6],
      [2, 6],
    ]);
  });

  it("draws a colon as two small squares, for the note of a page header", () => {
    const image = blank(10, 10);

    drawText(image, ":", 0, 0, 1);

    expect(lit(image)).toEqual([
      [1, 1],
      [2, 1],
      [1, 2],
      [2, 2],
      [1, 4],
      [2, 4],
      [1, 5],
      [2, 5],
    ]);
  });

  it("refuses a character that has no glyph", () => {
    expect(() => {
      drawText(blank(20, 20), "é", 0, 0, 1);
    }).toThrow(/no glyph/u);
  });

  it("clips a text at the edge of the image", () => {
    const image = blank(4, 4);

    drawText(image, "A", 2, 2, 1);

    expect(lit(image).every(([column, row]) => column < 4 && row < 4)).toBe(true);
  });
});

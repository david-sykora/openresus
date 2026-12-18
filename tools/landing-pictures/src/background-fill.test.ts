import { describe, expect, it } from "vitest";

import { MAX_SOFT_EDGE_PX, backgroundAlpha } from "./background-fill.js";
import { LandingPicturesError } from "./landing-pictures-error.js";

import type { BackgroundOptions, DistanceMask } from "./background-fill.js";

const KEPT = 255;
const FAR = 200;
const NEAR = 0;

/** A picture of `size` x `size` pixels drawn from text rows: `.` is background colour, `#` is art. */
function maskOf(rows: readonly string[]): DistanceMask {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const distance = Uint8Array.from(
    rows.flatMap((row) => Array.from(row, (cell) => (cell === "." ? NEAR : FAR))),
  );
  return { width, height, distance };
}

function rowsOf(alpha: Uint8Array, width: number): readonly (readonly number[])[] {
  const rows: number[][] = [];
  for (let start = 0; start < alpha.length; start += width) {
    rows.push([...alpha.subarray(start, start + width)]);
  }
  return rows;
}

const HARD: BackgroundOptions = { tolerance: 8, cutPx: 0, softPx: 0, minEnclosedPixels: Infinity };

describe("backgroundAlpha", () => {
  it("makes the area that touches the edge transparent and keeps the art", () => {
    const alpha = backgroundAlpha(maskOf(["......", ".####.", ".####.", "......"]), HARD);
    expect(rowsOf(alpha, 6)).toEqual([
      [0, 0, 0, 0, 0, 0],
      [0, KEPT, KEPT, KEPT, KEPT, 0],
      [0, KEPT, KEPT, KEPT, KEPT, 0],
      [0, 0, 0, 0, 0, 0],
    ]);
  });

  it("does not touch the art inside: a background-coloured area that the art encloses stays opaque", () => {
    const alpha = backgroundAlpha(
      maskOf([".......", ".#####.", ".#...#.", ".#####.", "......."]),
      HARD,
    );
    expect(alpha[2 * 7 + 3]).toBe(KEPT);
    expect(alpha[0]).toBe(0);
  });

  it("a large enclosed area is background too, a small one stays (the opening of a handle against the white of a letter)", () => {
    const rows = [".........", ".#######.", ".#.....#.", ".#.#...#.", ".#######.", "........."];
    const keepBoth = backgroundAlpha(maskOf(rows), HARD);
    expect(keepBoth[2 * 9 + 2]).toBe(KEPT);
    const options = { ...HARD, minEnclosedPixels: 5 };
    const alpha = backgroundAlpha(maskOf(rows), options);
    // The room is one connected region of 9 pixels: 5 in its first row and 4 in the second.
    expect(alpha[2 * 9 + 2]).toBe(0);
    const smallOnly = backgroundAlpha(maskOf(rows), { ...options, minEnclosedPixels: 10 });
    expect(smallOnly[2 * 9 + 2]).toBe(KEPT);
  });

  it("cuts the pixels of the art that touch the background, then grows the alpha over the soft edge", () => {
    const options = { tolerance: 8, cutPx: 1, softPx: 2, minEnclosedPixels: Infinity };
    const row = "....###########";
    const alpha = backgroundAlpha(maskOf([row, row, row]), options);
    // Distance from the background in pixels: 1 is cut, 2 and 3 are the soft edge, 4 on is kept.
    expect([...alpha.subarray(0, 12)]).toEqual([0, 0, 0, 0, 0, 85, 170, 255, 255, 255, 255, 255]);
  });

  it("the soft edge is at most 2 px: 3 is refused", () => {
    expect(MAX_SOFT_EDGE_PX).toBe(2);
    const mask = maskOf(["..", ".."]);
    expect(() => backgroundAlpha(mask, { ...HARD, softPx: 3 })).toThrow(LandingPicturesError);
    expect(() => backgroundAlpha(mask, { ...HARD, softPx: -1 })).toThrow(LandingPicturesError);
    expect(() => backgroundAlpha(mask, { ...HARD, cutPx: 1.5 })).toThrow(LandingPicturesError);
    expect(backgroundAlpha(mask, { ...HARD, softPx: 2 })).toHaveLength(4);
  });

  it("a picture without background colour stays opaque, as the front of a device that ends at its edge", () => {
    const alpha = backgroundAlpha(maskOf(["####", "####"]), HARD);
    expect([...alpha]).toEqual(Array.from({ length: 8 }, () => KEPT));
  });

  it("a mask whose size does not fit its values is refused", () => {
    expect(() =>
      backgroundAlpha({ width: 3, height: 3, distance: new Uint8Array(4) }, HARD),
    ).toThrow(LandingPicturesError);
  });

  it("the tolerance decides: a pixel at the tolerance is background, one above it is art", () => {
    const distance = Uint8Array.from([8, 9, 8]);
    const alpha = backgroundAlpha({ width: 3, height: 1, distance }, HARD);
    expect([...alpha]).toEqual([0, KEPT, 0]);
  });
});

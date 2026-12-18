import { plotPixel } from "./strip-raster.js";

import type { GrayImage } from "./png-encoder.js";

/** Columns of a glyph. */
export const GLYPH_WIDTH = 5;

/** Rows of a glyph. */
export const GLYPH_HEIGHT = 7;

/** Empty columns between two glyphs. */
const GLYPH_GAP = 1;

/** The glyphs: seven rows of five characters, `#` for a lit pixel, for the characters of lead names, rhythm ids and the numbers of a pathology and the notes of a page header. */
const GLYPH_ROWS: ReadonlyMap<string, readonly string[]> = new Map<string, readonly string[]>([
  ["A", [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"]],
  ["B", ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."]],
  ["C", [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."]],
  ["D", ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."]],
  ["E", ["#####", "#....", "#....", "####.", "#....", "#....", "#####"]],
  ["F", ["#####", "#....", "#....", "####.", "#....", "#....", "#...."]],
  ["G", [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".###."]],
  ["H", ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"]],
  ["I", [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."]],
  ["J", ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."]],
  ["K", ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"]],
  ["L", ["#....", "#....", "#....", "#....", "#....", "#....", "#####"]],
  ["M", ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"]],
  ["N", ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"]],
  ["O", [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."]],
  ["P", ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."]],
  ["Q", [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"]],
  ["R", ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"]],
  ["S", [".####", "#....", "#....", ".###.", "....#", "....#", "####."]],
  ["T", ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."]],
  ["U", ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."]],
  ["V", ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."]],
  ["W", ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"]],
  ["X", ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"]],
  ["Y", ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."]],
  ["Z", ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"]],
  ["a", [".....", ".....", ".###.", "....#", ".####", "#...#", ".####"]],
  ["0", [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."]],
  ["1", ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."]],
  ["2", [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"]],
  ["3", ["####.", "....#", "....#", ".###.", "....#", "....#", "####."]],
  ["4", ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."]],
  ["5", ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."]],
  ["6", [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."]],
  ["7", ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."]],
  ["8", [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."]],
  ["9", [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."]],
  ["-", [".....", ".....", ".....", "#####", ".....", ".....", "....."]],
  [".", [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."]],
  [":", [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."]],
]);

/**
 * Width of a text in pixels.
 *
 * @param text - The text.
 * @param scale - Pixels per glyph pixel.
 * @returns The width in pixels.
 */
export function textWidthPx(text: string, scale: number): number {
  return text.length === 0 ? 0 : (text.length * (GLYPH_WIDTH + GLYPH_GAP) - GLYPH_GAP) * scale;
}

/**
 * Draws a text with the 5 x 7 bitmap font, every glyph pixel as a square of `scale` pixels.
 *
 * @param image - The paper.
 * @param text - Lead names (`aVR`) and rhythm ids in capitals (`BUNDLE-BRANCH-BLOCK`): A to Z, `a`, 0 to 9, `-`, `.`, `:` and space.
 * @param left - Pixel column of the top left corner.
 * @param top - Pixel row of the top left corner.
 * @param scale - Pixels per glyph pixel (at least 1).
 * @throws {Error} For a character that has no glyph.
 */
export function drawText(
  image: GrayImage,
  text: string,
  left: number,
  top: number,
  scale: number,
): void {
  for (const [index, character] of Array.from(text).entries()) {
    if (character !== " ") {
      const rows = GLYPH_ROWS.get(character);
      if (rows === undefined) {
        throw new Error(`The bitmap font has no glyph for '${character}'`);
      }
      drawGlyph(image, rows, left + index * (GLYPH_WIDTH + GLYPH_GAP) * scale, top, scale);
    }
  }
}

function drawGlyph(
  image: GrayImage,
  rows: readonly string[],
  left: number,
  top: number,
  scale: number,
): void {
  for (const [row, pattern] of rows.entries()) {
    for (const [column, pixel] of Array.from(pattern).entries()) {
      if (pixel === "#") {
        fillSquare(image, left + column * scale, top + row * scale, scale);
      }
    }
  }
}

function fillSquare(image: GrayImage, left: number, top: number, size: number): void {
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      plotPixel(image, left + column, top + row);
    }
  }
}

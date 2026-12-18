/**
 * The advance widths of the glyphs of the `text` face (Noto Sans Condensed Bold, D3-SCR-116) for the
 * characters of the wordmark and of the switch-off texts in English, Czech and Ukrainian, in 1/1000
 * em. They come from the `hmtx` table of the bundled font through its character map; the width tests
 * of the power screens measure with them (D3-SCR-113, D3-SCR-114). Kerning is not included.
 */
export const TEXT_FACE_ADVANCES: Readonly<Record<string, number>> = {
  " ": 204,
  ".": 263,
  "3": 494,
  D: 611,
  M: 823,
  S: 461,
  V: 549,
  d: 539,
  e: 499,
  g: 539,
  h: 545,
  i: 260,
  l: 259,
  m: 815,
  n: 545,
  o: 529,
  p: 539,
  r: 377,
  s: 412,
  t: 361,
  u: 545,
  v: 482,
  w: 732,
  y: 482,
  á: 504,
  é: 499,
  í: 260,
  В: 563,
  С: 531,
  б: 532,
  в: 506,
  д: 558,
  е: 493,
  и: 571,
  к: 501,
  м: 722,
  н: 552,
  о: 527,
  с: 435,
  т: 422,
  у: 483,
  я: 504,
};

/**
 * The advance width of a text in the `text` face at an em size, in px, without kerning.
 *
 * @param text - A text of the characters above.
 * @param emPx - The em size in px.
 * @returns The width in px.
 */
export function textFaceWidthOf(text: string, emPx: number): number {
  const advances = new Map(Object.entries(TEXT_FACE_ADVANCES));
  let units = 0;
  for (const glyph of text) {
    units += advances.get(glyph) ?? Number.POSITIVE_INFINITY;
  }
  return (units * emPx) / 1000;
}

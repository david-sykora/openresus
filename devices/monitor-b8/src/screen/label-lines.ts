import { entryOf } from "../lookup.js";
import { textWidthPx } from "./text-metrics.js";
import { TYPE_CLASSES } from "./typography.js";

import type { TypeClass } from "./typography.js";

/** The character that separates the lines of a label with an explicit break (`Main`/`Setup`). */
export const LABEL_BREAK = "\n";

/** The most lines a key, tab or button label has (B8-SCR-063, B8-SCR-069, B8-SCR-073). */
export const LABEL_MAX_LINES = 2;

/**
 * The lines of a label (B8-SCR-063, B8-SCR-069, B8-SCR-073): a text with an explicit break keeps its
 * lines; any other text is one line when it fits the width and otherwise breaks at the last space
 * that fits, into at most two lines (what would be a third line stays on the second).
 *
 * @param text - The text of the catalogue entry.
 * @param typeClass - The type class the label is drawn in.
 * @param width - The width available, in px.
 * @returns One or two lines.
 */
export function labelLines(text: string, typeClass: TypeClass, width: number): readonly string[] {
  if (text.includes(LABEL_BREAK)) {
    return text.split(LABEL_BREAK).slice(0, LABEL_MAX_LINES);
  }
  if (textWidthPx(text, typeClass) <= width) {
    return [text];
  }
  const words = text.split(" ");
  const split = words.findIndex((_word, index) => {
    const head = words.slice(0, index + 1).join(" ");
    return index > 0 && textWidthPx(head, typeClass) > width;
  });
  return split < 1 ? [text] : [words.slice(0, split).join(" "), words.slice(split).join(" ")];
}

/**
 * The first row of the capitals of each line of a label: the block of lines, `pitch` apart, is
 * centred vertically in a box (B8-SCR-063, B8-SCR-072).
 *
 * @param lineCount - The number of lines.
 * @param boxTop - The top row of the box.
 * @param boxHeight - The height of the box.
 * @param pitch - The distance between two lines.
 * @param typeClass - The type class, which gives the cap height.
 * @returns The cap top of every line, whole px.
 */
export function centredCapTops(
  lineCount: number,
  boxTop: number,
  boxHeight: number,
  pitch: number,
  typeClass: TypeClass,
): readonly number[] {
  const block = (lineCount - 1) * pitch + entryOf(TYPE_CLASSES, typeClass).capPx;
  const first = Math.round(boxTop + (boxHeight - block) / 2);
  return Array.from({ length: lineCount }, (_unused, index) => first + index * pitch);
}

import { textWidthPx } from "./text-metrics.js";
import { LINE_PART_GAP_PX } from "./window-layout.js";

/**
 * The three lines of the parameter windows that have small labels and one large number: `PR <n> /min`
 * of the SpO2 window and `Fi <n>` and `RR <n> /min` of the CO2 window (B8-SCR-119, B8-SPO-001,
 * B8-CO2-002). The prefix and the unit come from the catalogue entry of the whole line, so no text
 * of any language changes.
 */

/**
 * A private-use character that stands for the number while a catalogue text is translated, so the
 * text can be split at it into the prefix and the unit.
 */
export const LINE_VALUE_MARKER = "";

/** One line: the prefix and the unit in `winLabel`, the number in `valueSecondary`. */
export interface WindowLine {
  /** `PR`, `Fi`, `RR`. */
  readonly prefix: string;
  /** The number, or `---`. */
  readonly value: string;
  /** `/min`; empty for `Fi`. */
  readonly unit: string;
}

/**
 * Splits a catalogue text of a line into its prefix and unit.
 *
 * @param template - The catalogue text translated with {@link LINE_VALUE_MARKER} as the number.
 * @param value - The number of the line.
 * @returns The three parts; the prefix and the unit are trimmed.
 */
export function windowLineOf(template: string, value: string): WindowLine {
  const [before = "", after = ""] = template.split(LINE_VALUE_MARKER);
  return { prefix: before.trim(), value, unit: after.trim() };
}

/** Which part of a line a piece of text is. */
export type LinePartRole = "prefix" | "value" | "unit";

/** One part of a line with its class and its left edge. */
export interface LinePart {
  readonly role: LinePartRole;
  readonly text: string;
  readonly typeClass: "winLabel" | "valueSecondary";
  /** The left edge of the advance box, in px from the left edge of the window. */
  readonly x: number;
}

/** The parts of a line placed on one baseline. */
export interface LineLayout {
  readonly parts: readonly LinePart[];
  /** The left edge of the first part. */
  readonly left: number;
  /** The width from the left edge of the first part to the right edge of the last one. */
  readonly width: number;
}

/** Where a line stands: its left edge, or its centre. */
export type LineAnchor = "start" | "centre";

/** A part before its place is known. */
interface LinePiece {
  readonly role: LinePartRole;
  readonly text: string;
  readonly typeClass: LinePart["typeClass"];
}

/**
 * Places the parts of a line: 21 px between the advance boxes of two parts, an empty part
 * (the unit of `Fi`) left out (B8-SCR-119).
 *
 * @param line - The line.
 * @param anchor - `start`: `x` is the left edge; `centre`: `x` is the centre of the group.
 * @param x - The left edge or the centre, in px from the left edge of the window.
 * @returns The parts with their left edges.
 */
export function lineLayoutOf(line: WindowLine, anchor: LineAnchor, x: number): LineLayout {
  const all: readonly LinePiece[] = [
    { role: "prefix", text: line.prefix, typeClass: "winLabel" },
    { role: "value", text: line.value, typeClass: "valueSecondary" },
    { role: "unit", text: line.unit, typeClass: "winLabel" },
  ];
  const pieces = all.filter((piece) => piece.text !== "");
  const widths = pieces.map((piece) => textWidthPx(piece.text, piece.typeClass));
  const width =
    widths.reduce((sum, each) => sum + each, 0) + LINE_PART_GAP_PX * Math.max(0, pieces.length - 1);
  const left = anchor === "centre" ? x - width / 2 : x;
  const parts = pieces.map((piece, index): LinePart => ({
    ...piece,
    x: left + widths.slice(0, index).reduce((sum, each) => sum + each + LINE_PART_GAP_PX, 0),
  }));
  return { parts, left, width };
}

import { entryOf } from "../lookup.js";
import {
  MESSAGE_ADVANCES,
  MESSAGE_PNUM_ADVANCES,
  MESSAGE_SS04_ADVANCES,
  TEXT_ADVANCES,
  TEXT_PNUM_ADVANCES,
  TEXT_SS04_ADVANCES,
} from "./text-metrics-tables.js";
import { TYPE_CLASSES } from "./typography.js";

import type { FigureStyle, FontFace, TypeClass } from "./typography.js";

/** Measures a text in a type class, in px. The screen's layout takes it as a parameter (B8-SCR-016). */
export type TextMeasure = (text: string, typeClass: TypeClass) => number;

/** The advances of a face in thousandths of the em, by character. */
function advancesOf(table: string): ReadonlyMap<string, number> {
  return new Map(
    table.split(",").map((entry): readonly [string, number] => {
      const [code = "", advance = ""] = entry.split(":");
      return [String.fromCodePoint(Number.parseInt(code, 16)), Number(advance)];
    }),
  );
}

/**
 * The advances of a face after the features of a class: stylistic set 4 for every class and
 * proportional figures for the classes that have them (B8-SCR-114). The two features substitute
 * different glyphs (the digits, the capital `I` and `J`), so the order does not matter.
 */
function featured(
  base: string,
  proportional: string,
  stylistic: string,
): Readonly<Record<FigureStyle, ReadonlyMap<string, number>>> {
  const withStylistic = new Map([...advancesOf(base), ...advancesOf(stylistic)]);
  return {
    tabular: withStylistic,
    proportional: new Map([...withStylistic, ...advancesOf(proportional)]),
  };
}

const ADVANCES: Readonly<
  Record<FontFace, Readonly<Record<FigureStyle, ReadonlyMap<string, number>>>>
> = {
  text: featured(TEXT_ADVANCES, TEXT_PNUM_ADVANCES, TEXT_SS04_ADVANCES),
  message: featured(MESSAGE_ADVANCES, MESSAGE_PNUM_ADVANCES, MESSAGE_SS04_ADVANCES),
};

/**
 * The width of a text in a type class, in px: the sum of the advances of its characters after the
 * features of the class at the em of the class, without kerning, plus the letter spacing of the
 * class between two characters. A character that the table does not hold has the width of a digit.
 *
 * @param text - The text.
 * @param typeClass - The type class.
 * @returns The width in px.
 */
export const textWidthPx: TextMeasure = (text, typeClass) => {
  const { face, figures, emPx, trackingPx } = entryOf(TYPE_CLASSES, typeClass);
  const advances = entryOf(entryOf(ADVANCES, face), figures);
  const fallback = advances.get("0") ?? 0;
  let thousandths = 0;
  let characters = 0;
  for (const character of text) {
    thousandths += advances.get(character) ?? fallback;
    characters += 1;
  }
  return (thousandths * emPx) / 1000 + Math.max(0, characters - 1) * trackingPx;
};

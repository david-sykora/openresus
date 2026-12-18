import { entryOf } from "../lookup.js";
import { PROMPT_ADVANCES } from "./prompt-advances.js";
import { TYPE_CLASSES } from "./typography.js";

/** The advance of a glyph that the table does not have, in 1/1000 em: half an em. */
const FALLBACK_ADVANCE = 500;

const ADVANCES: ReadonlyMap<string, number> = new Map(Object.entries(PROMPT_ADVANCES));

/**
 * The width of a text in the face of `therapyPrompt` (D3-SCR-097), from the advance widths of its
 * glyphs.
 *
 * @param text - The text.
 * @returns The width in px.
 */
export function promptTextWidth(text: string): number {
  const { emPx } = entryOf(TYPE_CLASSES, "therapyPrompt");
  let units = 0;
  for (const glyph of text) {
    units += ADVANCES.get(glyph) ?? FALLBACK_ADVANCE;
  }
  return (units * emPx) / 1000;
}

/**
 * Wraps a prompt at spaces: each line takes as many words as keep it inside `limitPx`; a single
 * word wider than the limit stays on a line of its own.
 *
 * @param text - The prompt.
 * @param limitPx - The widest a line may be.
 * @returns The lines, top to bottom.
 */
export function wrapPrompt(text: string, limitPx: number): readonly string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(" ")) {
    const candidate = current === "" ? word : `${current} ${word}`;
    if (current !== "" && promptTextWidth(candidate) > limitPx) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  lines.push(current);
  return lines;
}

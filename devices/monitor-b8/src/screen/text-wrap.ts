import { MESSAGE_BOX_SIZE, MESSAGE_LINE_PITCH_PX, MESSAGE_MAX_LINES } from "./layout.js";

/** The character that separates the lines of a catalogue text with explicit breaks (`Not`/`Implemented`, B8-MSG-003). */
export const EXPLICIT_BREAK = "\n";

/** Measures a text of a message box in px; the screen gives the width of the face, tests give a fake. */
export type LineMeasure = (text: string) => number;

/**
 * Breaks a text into the lines of a message box at the last space that fits the width, greedily
 * (B8-SCR-016, OQ-1044). A word that is wider than the box stays alone on its line.
 */
function wrapWords(text: string, width: number, measure: LineMeasure): readonly string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(" ")) {
    const candidate = current === "" ? word : `${current} ${word}`;
    if (current === "" || measure(candidate) <= width) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  lines.push(current);
  return lines;
}

/** A text broken into two lines and the width of the wider one. */
interface TwoLines {
  readonly lines: readonly string[];
  readonly widest: number;
}

/**
 * The two lines of a text with spaces, broken at the space that makes the wider of the two lines
 * narrowest; on a tie the earlier space wins (B8-SCR-016, OQ-1044).
 */
function balancedSplit(words: readonly string[], measure: LineMeasure): TwoLines {
  const candidates = Array.from({ length: words.length - 1 }, (_unused, index): TwoLines => {
    const lines = [words.slice(0, index + 1).join(" "), words.slice(index + 1).join(" ")];
    return { lines, widest: Math.max(...lines.map(measure)) };
  });
  return candidates.reduce((best, each) => (each.widest < best.widest ? each : best));
}

/** At most three lines: what would be a fourth line stays on the third. */
function atMostThree(lines: readonly string[]): readonly string[] {
  return lines.length <= MESSAGE_MAX_LINES
    ? lines
    : [...lines.slice(0, MESSAGE_MAX_LINES - 1), lines.slice(MESSAGE_MAX_LINES - 1).join(" ")];
}

/**
 * The lines of a message box (B8-SCR-016, B8-MSG-003): a text with explicit line breaks keeps
 * them; a text of one word is one line; any other text is two lines broken at the space that makes
 * the wider line narrowest (the earlier space on a tie), and when that wider line does not fit the
 * width the text is broken greedily at the last space that fits. At most three lines.
 *
 * @param text - The text of the catalogue entry.
 * @param measure - Measures a line in px in the type class `message`.
 * @param width - The width of the box; the width of a message box by default.
 * @returns One to three lines.
 */
export function messageLines(
  text: string,
  measure: LineMeasure,
  width: number = MESSAGE_BOX_SIZE.width,
): readonly string[] {
  if (text.includes(EXPLICIT_BREAK)) {
    return atMostThree(text.split(EXPLICIT_BREAK));
  }
  if (!text.includes(" ")) {
    return [text];
  }
  const balanced = balancedSplit(text.split(" "), measure);
  return atMostThree(balanced.widest <= width ? balanced.lines : wrapWords(text, width, measure));
}

/**
 * The first row of the capitals of each line of a message: the block of lines, `pitch` apart, is
 * centred vertically in the box (B8-SCR-016).
 *
 * @param lineCount - The number of lines, 1 to 3.
 * @param boxTop - The top row of the box.
 * @param boxHeight - The height of the box.
 * @param capPx - The cap height of the type class.
 * @returns The cap top of every line, whole px.
 */
export function messageCapTops(
  lineCount: number,
  boxTop: number,
  boxHeight: number,
  capPx: number,
): readonly number[] {
  const block = (lineCount - 1) * MESSAGE_LINE_PITCH_PX + capPx;
  const first = Math.round(boxTop + (boxHeight - block) / 2);
  return Array.from(
    { length: lineCount },
    (_unused, index) => first + index * MESSAGE_LINE_PITCH_PX,
  );
}

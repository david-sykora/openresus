/** Source of the requirement ID pattern: `L15-AED-031`, `AB-01` is not an ID. */
const ID_SOURCE = "[A-Z][A-Z0-9]*-[A-Z0-9]+-\\d{3}";

/** Matches a whole string that is one requirement ID. */
const WHOLE_ID = new RegExp(`^${ID_SOURCE}$`);

/** Matches a requirement ID at the start of a string, not followed by more ID characters. */
const LEADING_ID = new RegExp(`^(${ID_SOURCE})(?![A-Z0-9])`);

/** Matches a Markdown table row whose first cell is a requirement ID. */
const ROW_WITH_LEADING_ID = new RegExp(`^\\|\\s*(${ID_SOURCE})\\s*\\|`);

/** Matches a line that ends with a definition marker `(<ID>)` or `(<ID>; <text>)`. */
const LINE_ENDING_MARKER = new RegExp(`\\((${ID_SOURCE})(?:;[^)]*)?\\)\\s*$`);

/** Returns true when the text is exactly one requirement ID. */
export function isRequirementId(text: string): boolean {
  return WHOLE_ID.test(text);
}

/** Returns the requirement ID a title starts with, or undefined. */
export function leadingRequirementId(title: string): string | undefined {
  return LEADING_ID.exec(title)?.[1];
}

/** Returns the requirement ID in the first cell of a Markdown table row, or undefined. */
export function rowRequirementId(line: string): string | undefined {
  return ROW_WITH_LEADING_ID.exec(line)?.[1];
}

/**
 * Returns the ID in the last cell of a Markdown table row (a trailing `Req`
 * column) when that cell is exactly one requirement ID, or undefined.
 */
export function trailingCellRequirementId(line: string): string | undefined {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) {
    return undefined;
  }
  const inner = trimmed.slice(0, -1);
  const cell = inner.slice(inner.lastIndexOf("|") + 1).trim();
  return isRequirementId(cell) ? cell : undefined;
}

/**
 * Returns the ID of a definition marker at the end of a line, `(<ID>)` or
 * `(<ID>; <text>)`, or undefined. References such as `(L15-SCR-002/004)` or
 * an ID in the middle of a sentence are not markers.
 */
export function lineEndingMarkerId(line: string): string | undefined {
  return LINE_ENDING_MARKER.exec(line)?.[1];
}

/** Returns true when the text contains the ID as a whole token (not as part of a longer ID). */
export function containsRequirementId(text: string, id: string): boolean {
  let from = text.indexOf(id);
  while (from !== -1) {
    const before = text.charAt(from - 1);
    const after = text.charAt(from + id.length);
    if (!/[A-Z0-9-]/.test(before) && !/[A-Z0-9]/.test(after)) {
      return true;
    }
    from = text.indexOf(id, from + 1);
  }
  return false;
}

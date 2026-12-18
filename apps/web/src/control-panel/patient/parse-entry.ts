/**
 * Parses a typed vital entry. A comma is accepted as the decimal mark.
 *
 * @param text - Field text.
 * @returns A finite number, or undefined when the text is not a plain number.
 */
export function parseEntryNumber(text: string): number | undefined {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed.length === 0) {
    return undefined;
  }
  for (const character of trimmed) {
    if (!isNumberCharacter(character)) {
      return undefined;
    }
  }
  if (trimmed === "-" || trimmed === "." || trimmed.endsWith(".")) {
    return undefined;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : undefined;
}

function isNumberCharacter(character: string): boolean {
  return character === "-" || character === "." || (character >= "0" && character <= "9");
}

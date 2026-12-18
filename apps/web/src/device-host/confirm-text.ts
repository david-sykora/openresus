/** The text before and after the session code in a sentence (DM-09). */
export interface TextAroundCode {
  readonly before: string;
  readonly after: string;
}

/**
 * Splits a sentence that holds the session code at the last place the code stands, so the page can
 * draw the code in the monospaced face (UI-33). A sentence without the code is returned whole in
 * `before`.
 *
 * @param text - The translated sentence with the code in it.
 * @param code - The session code.
 */
export function splitAtCode(text: string, code: string): TextAroundCode {
  const index = code === "" ? -1 : text.lastIndexOf(code);
  if (index < 0) {
    return { before: text, after: "" };
  }
  return { before: text.slice(0, index), after: text.slice(index + code.length) };
}

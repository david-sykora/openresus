/** The ellipsis that ends a text cut to its limit. */
const ELLIPSIS = "…";

/**
 * Cuts a text to a number of characters, ending it with an ellipsis when it was cut.
 *
 * @param text - The text.
 * @param limit - The most characters the result may have, at least 1.
 * @returns The text itself when it fits, else its beginning and an ellipsis (exactly `limit` characters).
 */
export function truncateText(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit - ELLIPSIS.length)}${ELLIPSIS}`;
}

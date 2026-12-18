const WORD_START_PATTERN = /-([a-z0-9])/gu;

/**
 * Turns a kebab-case key into camelCase (`sodium-bicarbonate` into `sodiumBicarbonate`), the form
 * of the segments of a message key.
 *
 * @param key - A kebab-case key.
 * @returns The camelCase form.
 */
export function kebabToCamel(key: string): string {
  return key.replace(WORD_START_PATTERN, (_match, letter: string) => letter.toUpperCase());
}

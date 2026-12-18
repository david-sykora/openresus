const PLACEHOLDER_PATTERN = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

/** The placeholder every plural message may use for the number that selects its category. */
export const COUNT_PLACEHOLDER = "count";

/**
 * Replaces every well-formed `{name}` placeholder in `text` with the result of
 * `replace(name, placeholder)`; all other text is kept as written.
 */
export function replacePlaceholders(
  text: string,
  replace: (name: string, placeholder: string) => string,
): string {
  return text.replace(PLACEHOLDER_PATTERN, (placeholder: string, name: string): string =>
    replace(name, placeholder),
  );
}

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/** Placeholder names (`{name}`) used in `text`, without duplicates, sorted. */
export function extractPlaceholders(text: string): readonly string[] {
  const names = new Set<string>();
  for (const match of text.matchAll(PLACEHOLDER_PATTERN)) {
    const name = match[1];
    if (name !== undefined) {
      names.add(name);
    }
  }
  return [...names].sort(compareText);
}

/**
 * Describes the first violation of the message syntax (plain text with
 * `{name}` placeholders and no other syntax), or returns undefined when the
 * text is valid. A brace that is not part of a well-formed placeholder is a
 * violation, because the syntax has no escape sequence.
 */
export function findSyntaxError(text: string): string | undefined {
  const remainder = text.replace(PLACEHOLDER_PATTERN, "");
  const index = remainder.search(/[{}]/);
  if (index < 0) {
    return undefined;
  }
  const brace = remainder.charAt(index);
  return `unsupported brace "${brace}" (only {name} placeholders with letters and digits are allowed)`;
}

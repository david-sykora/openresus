/** A denylisted term found in a text. */
export interface TermMatch {
  readonly term: string;
  readonly line: number;
}

/** Compiled form of a denylist, reusable across many texts. */
export interface TermMatcher {
  readonly findMatches: (text: string) => readonly TermMatch[];
}

const SEPARATORS_IN_TERM = /[\s_.-]+/g;
const FLEXIBLE_SEPARATOR = "[\\s_.-]*";
const WORD_END_MARKER = "$";
const NOT_FOLLOWED_BY_ALPHANUMERIC = "(?![a-z0-9])";

function escapeForRegExp(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
}

/**
 * Builds a case-insensitive pattern for a term. Separators inside the term
 * (space, underscore, dot, hyphen) match any run of separators, so a term
 * like "foo bar" also catches "foo_bar", "foo-bar" and "FooBar".
 *
 * A term ending with `$` must not be followed by a letter or digit, for marks
 * that are a prefix of an ordinary word ("foo$" catches "FOO" and "foo_x" but
 * not "food").
 */
export function termToPattern(term: string): RegExp {
  const wordEnd = term.endsWith(WORD_END_MARKER);
  const body = wordEnd ? term.slice(0, -WORD_END_MARKER.length) : term;
  const parts = body
    .split(SEPARATORS_IN_TERM)
    .filter((part) => part.length > 0)
    .map(escapeForRegExp);
  const source = parts.join(FLEXIBLE_SEPARATOR) + (wordEnd ? NOT_FOLLOWED_BY_ALPHANUMERIC : "");
  // The pattern is assembled from escaped literal parts only.
  // eslint-disable-next-line security/detect-non-literal-regexp -- parts are escaped literals from the denylist
  return new RegExp(source, "i");
}

/** Compiles a denylist into a matcher that reports matches with line numbers. */
export function createTermMatcher(terms: readonly string[]): TermMatcher {
  const patterns = terms.map((term) => ({ term, pattern: termToPattern(term) }));
  return {
    findMatches: (text: string): readonly TermMatch[] => {
      const lines = text.split("\n");
      return lines.flatMap((lineText, index) =>
        patterns
          .filter(({ pattern }) => pattern.test(lineText))
          .map(({ term }) => ({ term, line: index + 1 })),
      );
    },
  };
}

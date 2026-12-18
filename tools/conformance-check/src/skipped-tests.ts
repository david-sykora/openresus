import { CALL_START, LITERAL_TITLE, skipParentheses, titleSearchStart } from "./test-titles.js";

/** Start of the skipped spellings of the test functions: `xit(`, `xtest(`, `xdescribe(`. */
const X_CALL_START = /\bx(?:it|test|describe)\b(?=[(`])/g;
const CALL_WITHOUT_CALLBACK = /^\s*,?\s*\)/;
const SKIPPING_MODIFIERS: readonly string[] = ["skip", "todo", "fixme"];

/** A span of the source text, from `start` up to but not including `end`. */
interface Span {
  readonly start: number;
  readonly end: number;
}

/** A test, suite or `.each` call found in the text, with the span of its title literal. */
interface TitledCall {
  /** The call is skipped or todo by its own spelling or because it has no callback. */
  readonly inactive: boolean;
  readonly title: Span;
  /** The span from the argument list to its closing parenthesis, which holds nested tests. */
  readonly body: Span;
}

function hasSkippingSpelling(chain: string): boolean {
  return chain.split(".").some((modifier) => SKIPPING_MODIFIERS.includes(modifier));
}

function describeCall(text: string, match: RegExpExecArray, chain: string): TitledCall | undefined {
  const start = titleSearchStart(text, match);
  const literal = start === undefined ? null : LITERAL_TITLE.exec(text.slice(start));
  if (start === undefined || literal === null) {
    return undefined;
  }
  const titleEnd = start + literal[0].length;
  const callEnd = skipParentheses(text, start - 1) ?? text.length;
  const quoteOffset = literal[0].length - literal[0].trimStart().length;
  return {
    inactive: hasSkippingSpelling(chain) || CALL_WITHOUT_CALLBACK.test(text.slice(titleEnd)),
    title: { start: start + quoteOffset, end: titleEnd },
    body: { start: titleEnd, end: callEnd },
  };
}

function findCalls(text: string): readonly TitledCall[] {
  const calls: TitledCall[] = [];
  for (const match of text.matchAll(CALL_START)) {
    const call = describeCall(text, match, match[1] ?? "");
    if (call !== undefined) {
      calls.push(call);
    }
  }
  for (const match of text.matchAll(X_CALL_START)) {
    const call = describeCall(text, match, "skip");
    if (call !== undefined) {
      calls.push(call);
    }
  }
  return calls;
}

function contains(outer: Span, inner: Span): boolean {
  return inner.start >= outer.start && inner.end <= outer.end;
}

/**
 * Returns the text with the title literal of every skipped or todo test replaced by spaces: a
 * test that is skipped (`it.skip`, `xit`, `test.fixme`), marked todo (`it.todo`), written without
 * a callback, or nested in a skipped suite does not test anything, so its title must not count
 * as a test of the requirement it names. Line breaks are kept.
 */
export function blankSkippedTestTitles(text: string): string {
  const calls = findCalls(text);
  const skippedBodies = calls.filter((call) => call.inactive).map((call) => call.body);
  const hidden = calls.filter(
    (call) => call.inactive || skippedBodies.some((body) => contains(body, call.title)),
  );
  let result = text;
  for (const call of hidden) {
    const blank = result.slice(call.title.start, call.title.end).replace(/[^\n]/g, " ");
    result = result.slice(0, call.title.start) + blank + result.slice(call.title.end);
  }
  return result;
}

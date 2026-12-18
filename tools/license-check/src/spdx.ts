import { SpdxSyntaxError } from "./errors.js";

/** A single licence identifier. A `WITH` exception is dropped; the base licence is kept. */
export interface SpdxLicence {
  readonly kind: "licence";
  readonly id: string;
}

/** Two expressions joined by `AND` (all must hold) or `OR` (any may hold). */
export interface SpdxCompound {
  readonly kind: "and" | "or";
  readonly left: SpdxExpression;
  readonly right: SpdxExpression;
}

/** A parsed SPDX licence expression. */
export type SpdxExpression = SpdxLicence | SpdxCompound;

const WORD_PATTERN = /\s*(\(|\)|[A-Za-z0-9.+:_-]+)/y;
const OPERATORS: ReadonlySet<string> = new Set(["AND", "OR", "WITH"]);

function splitWords(text: string): readonly string[] {
  const words: string[] = [];
  WORD_PATTERN.lastIndex = 0;
  let consumed = 0;
  let match = WORD_PATTERN.exec(text);
  while (match !== null) {
    const word = match[1];
    if (word !== undefined) {
      words.push(word);
    }
    consumed = WORD_PATTERN.lastIndex;
    match = WORD_PATTERN.exec(text);
  }
  if (text.slice(consumed).trim().length > 0) {
    throw new SpdxSyntaxError(`unexpected characters in "${text}"`);
  }
  return words;
}

/** Recursive-descent parser: `OR` binds weakest, then `AND`, then `WITH`. */
class ExpressionParser {
  private position = 0;

  public constructor(
    private readonly text: string,
    private readonly words: readonly string[],
  ) {}

  public parse(): SpdxExpression {
    const expression = this.parseOr();
    if (this.position < this.words.length) {
      throw this.error(`unexpected "${this.words[this.position] ?? ""}"`);
    }
    return expression;
  }

  private error(detail: string): SpdxSyntaxError {
    return new SpdxSyntaxError(`invalid SPDX expression "${this.text}": ${detail}`);
  }

  private parseOr(): SpdxExpression {
    let left = this.parseAnd();
    while (this.words[this.position] === "OR") {
      this.position += 1;
      left = { kind: "or", left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): SpdxExpression {
    let left = this.parseTerm();
    while (this.words[this.position] === "AND") {
      this.position += 1;
      left = { kind: "and", left, right: this.parseTerm() };
    }
    return left;
  }

  private parseTerm(): SpdxExpression {
    const word = this.words[this.position];
    if (word === undefined) {
      throw this.error("unexpected end of expression");
    }
    this.position += 1;
    if (word === "(") {
      const inner = this.parseOr();
      if (this.words[this.position] !== ")") {
        throw this.error('missing ")"');
      }
      this.position += 1;
      return inner;
    }
    if (word === ")" || OPERATORS.has(word)) {
      throw this.error(`unexpected "${word}"`);
    }
    if (this.words[this.position] === "WITH") {
      this.position += 1;
      this.parseExceptionId();
    }
    return { kind: "licence", id: word };
  }

  private parseExceptionId(): void {
    const word = this.words[this.position];
    if (word === undefined || word === "(" || word === ")" || OPERATORS.has(word)) {
      throw this.error('"WITH" needs an exception identifier');
    }
    this.position += 1;
  }
}

/**
 * Parses an SPDX licence expression (identifiers, `AND`, `OR`, `WITH`,
 * parentheses). Operators must be upper case. Throws `SpdxSyntaxError` for
 * anything else, including an empty string.
 */
export function parseSpdxExpression(text: string): SpdxExpression {
  return new ExpressionParser(text, splitWords(text)).parse();
}

/**
 * Evaluates an expression against the allowed identifiers (lower case):
 * `OR` passes if any alternative is allowed, `AND` needs all operands.
 */
export function isAllowedExpression(
  expression: SpdxExpression,
  allowedIds: ReadonlySet<string>,
): boolean {
  switch (expression.kind) {
    case "licence":
      return allowedIds.has(expression.id.toLowerCase());
    case "and":
      return (
        isAllowedExpression(expression.left, allowedIds) &&
        isAllowedExpression(expression.right, allowedIds)
      );
    case "or":
      return (
        isAllowedExpression(expression.left, allowedIds) ||
        isAllowedExpression(expression.right, allowedIds)
      );
  }
}

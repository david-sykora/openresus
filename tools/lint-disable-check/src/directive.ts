/** The linter a suppression comment is addressed to. */
export type SuppressionTool = "eslint" | "stylelint";

/** How a comment is written: `// text` or `/* text *\/`. */
export type CommentStyle = "line" | "block";

/** A comment found in a source file. Lines are 1-based. */
export interface RawComment {
  readonly style: CommentStyle;
  /** The text between the comment delimiters. */
  readonly body: string;
  readonly line: number;
}

/** An approved-form suppression: one rule and a reason. */
export interface AllowedDirective {
  readonly kind: "allowed";
  readonly tool: SuppressionTool;
  readonly rule: string;
  readonly reason: string;
}

/** A suppression comment in a form that is never allowed. */
export interface RejectedDirective {
  readonly kind: "rejected";
  readonly message: string;
}

/** What a pragma comment changes: the linter's own configuration or the coverage report. */
export type PragmaTool = "inline-config" | "coverage";

/**
 * A comment that changes the lint configuration inline or hides code from the coverage report.
 * It is as good as a suppression, so it needs an entry in the allowlist, one per file.
 */
export interface PragmaDirective {
  readonly kind: "pragma";
  readonly tool: PragmaTool;
  /** The allowlist rule name of the pragma, for example `v8 ignore` or `eslint-env`. */
  readonly rule: string;
  /** The comment text, shown in the report. */
  readonly text: string;
}

/** A comment that is not a suppression comment at all. */
export interface NotADirective {
  readonly kind: "none";
}

/** Outcome of classifying one comment. */
export type DirectiveResult =
  AllowedDirective | RejectedDirective | PragmaDirective | NotADirective;

/** Start of a suppression comment, as the linters themselves recognise it (name followed by whitespace or end). */
const DIRECTIVE_START = /^(eslint|stylelint)-(disable|enable)(-next-line|-line)?(?=\s|$)/;

/** Separator between rule list and description, `--` surrounded by whitespace or the text edges. */
const DESCRIPTION_SEPARATOR = /(?:^|\s)-{2,}(?:\s|$)/;

interface PragmaPattern {
  readonly tool: PragmaTool;
  readonly rule: string;
  readonly start: RegExp;
  /** ESLint reads its inline configuration only from block comments. */
  readonly blockOnly: boolean;
}

/** Inline ESLint configuration and the coverage pragmas of v8, istanbul and c8. */
const PRAGMAS: readonly PragmaPattern[] = [
  { tool: "inline-config", rule: "eslint-env", start: /^eslint-env(?=\s|$)/, blockOnly: true },
  { tool: "inline-config", rule: "global", start: /^globals?(?=\s)/, blockOnly: true },
  { tool: "inline-config", rule: "eslint-config", start: /^eslint(?=\s)/, blockOnly: true },
  { tool: "coverage", rule: "v8 ignore", start: /^v8\s+ignore(?=\s|$)/, blockOnly: false },
  {
    tool: "coverage",
    rule: "istanbul ignore",
    start: /^istanbul\s+ignore(?=\s|$)/,
    blockOnly: false,
  },
  { tool: "coverage", rule: "c8 ignore", start: /^c8\s+ignore(?=\s|$)/, blockOnly: false },
];

const RULE_NAME = /^[@A-Za-z0-9][\w./@-]*$/;

function requiredStyle(tool: SuppressionTool): CommentStyle {
  return tool === "eslint" ? "line" : "block";
}

function describeStyle(style: CommentStyle): string {
  return style === "line" ? "a `//` line comment" : "a `/* */` block comment";
}

function reject(message: string): RejectedDirective {
  return { kind: "rejected", message };
}

function allowedForm(tool: SuppressionTool): string {
  const isLine = requiredStyle(tool) === "line";
  const open = isLine ? "// " : "/* ";
  const close = isLine ? "" : " */";
  return `${open}${tool}-disable-next-line <rule> -- <reason>${close}`;
}

function parseRuleAndReason(tool: SuppressionTool, tail: string): DirectiveResult {
  const separator = DESCRIPTION_SEPARATOR.exec(tail);
  const rulePart = (separator === null ? tail : tail.slice(0, separator.index)).trim();
  const reason = separator === null ? "" : tail.slice(separator.index + separator[0].length).trim();
  if (rulePart.length === 0) {
    return reject(`${tool}-disable-next-line must name exactly one rule; use ${allowedForm(tool)}`);
  }
  if (/[\s,]/.test(rulePart)) {
    return reject(
      `${tool}-disable-next-line must name exactly one rule, found several; use ${allowedForm(tool)}`,
    );
  }
  if (!RULE_NAME.test(rulePart)) {
    return reject(`${tool}-disable-next-line has an invalid rule name "${rulePart}"`);
  }
  if (reason.length === 0) {
    return reject(`${tool}-disable-next-line ${rulePart} needs a reason; use ${allowedForm(tool)}`);
  }
  return { kind: "allowed", tool, rule: rulePart, reason };
}

function classifyPragma(comment: RawComment, body: string): DirectiveResult {
  const pragma = PRAGMAS.find(
    (candidate) =>
      candidate.start.test(body) && (comment.style === "block" || !candidate.blockOnly),
  );
  return pragma === undefined
    ? { kind: "none" }
    : { kind: "pragma", tool: pragma.tool, rule: pragma.rule, text: body };
}

/**
 * Classifies a comment. Only `// eslint-disable-next-line <rule> -- <reason>`
 * and `/* stylelint-disable-next-line <rule> -- <reason> *\/` are allowed;
 * every other disable or enable comment is rejected with an explanation.
 * Inline ESLint configuration (`/* eslint rule: ... *\/`, `eslint-env`, `global`) and coverage
 * pragmas (`v8 ignore`, `istanbul ignore`, `c8 ignore`) are returned as pragmas: they pass only
 * with an allowlist entry.
 */
export function classifyComment(comment: RawComment): DirectiveResult {
  const body = comment.body.trim();
  const start = DIRECTIVE_START.exec(body);
  const tool = start?.[1];
  if (start === null || (tool !== "eslint" && tool !== "stylelint")) {
    return classifyPragma(comment, body);
  }
  const name = `${tool}-${start[2] ?? ""}${start[3] ?? ""}`;
  if (name !== `${tool}-disable-next-line`) {
    return reject(`${name} is not allowed; use ${allowedForm(tool)}`);
  }
  const style = requiredStyle(tool);
  if (comment.style !== style) {
    return reject(`${name} must be written as ${describeStyle(style)}`);
  }
  if (body.includes("\n")) {
    return reject(`${name} must be on a single line`);
  }
  return parseRuleAndReason(tool, body.slice(start[0].length));
}

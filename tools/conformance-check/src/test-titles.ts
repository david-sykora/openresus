import { createProblem } from "./problem.js";
import { leadingRequirementId } from "./requirement-id.js";

import type { Problem } from "./problem.js";
import type { DefinedRequirement } from "./spec-parser.js";

/** A repository file with its content. */
export interface SourceFile {
  readonly path: string;
  readonly text: string;
}

/** A string literal title of an `it`, `test` or `describe` call. */
export interface TestTitle {
  readonly title: string;
  readonly line: number;
}

/** Start of an `it`, `test` or `describe` call with any chain of modifiers (`.only`, `.each`, ...). */
export const CALL_START = /\b(?:it|test|describe)\b([.A-Za-z]*)(?=[(`])/g;
export const LITERAL_TITLE = /^\s*(?:"([^"\n]*)"|'([^'\n]*)'|`([^`\n]*)`)/;
const CALL_OPEN = /^\s*\(/;
const QUOTES = "\"'`";

function lineAt(text: string, index: number): number {
  let line = 1;
  for (let position = text.indexOf("\n"); position !== -1 && position < index;) {
    line += 1;
    position = text.indexOf("\n", position + 1);
  }
  return line;
}

/** Returns the index after the string literal that starts at `start`, or undefined. */
function skipString(text: string, start: number): number | undefined {
  const quote = text.charAt(start);
  let index = start + 1;
  while (index < text.length) {
    const character = text.charAt(index);
    if (character === "\\") {
      index += 2;
    } else if (character === quote) {
      return index + 1;
    } else {
      index += 1;
    }
  }
  return undefined;
}

/** Returns the index after the balanced `( ... )` that starts at `start`, or undefined. */
export function skipParentheses(text: string, start: number): number | undefined {
  let depth = 0;
  let index = start;
  while (index < text.length) {
    const character = text.charAt(index);
    if (QUOTES.includes(character)) {
      const after = skipString(text, index);
      if (after === undefined) {
        return undefined;
      }
      index = after;
    } else {
      depth += character === "(" ? 1 : 0;
      depth -= character === ")" ? 1 : 0;
      index += 1;
      if (depth === 0) {
        return index;
      }
    }
  }
  return undefined;
}

/**
 * Returns where the argument list holding the title starts. For `.each` calls
 * the table comes first, `it.each(table)(title, ...)` or a tagged template.
 */
export function titleSearchStart(
  text: string,
  call: RegExpExecArray | RegExpMatchArray,
): number | undefined {
  const open = (call.index ?? 0) + call[0].length;
  if (!(call[1] ?? "").split(".").includes("each")) {
    return text.charAt(open) === "(" ? open + 1 : undefined;
  }
  const tableEnd = text.charAt(open) === "`" ? skipString(text, open) : skipParentheses(text, open);
  const argumentList = tableEnd === undefined ? null : CALL_OPEN.exec(text.slice(tableEnd));
  return tableEnd === undefined || argumentList === null
    ? undefined
    : tableEnd + argumentList[0].length;
}

/**
 * Extracts the string literal titles of `it`, `test` and `describe` calls,
 * including chained modifiers (`it.concurrent.only(`) and `.each` tables.
 */
export function extractTestTitles(text: string): readonly TestTitle[] {
  const titles: TestTitle[] = [];
  for (const call of text.matchAll(CALL_START)) {
    const start = titleSearchStart(text, call);
    const literal = start === undefined ? null : LITERAL_TITLE.exec(text.slice(start));
    if (literal !== null) {
      titles.push({
        title: literal[1] ?? literal[2] ?? literal[3] ?? "",
        line: lineAt(text, call.index),
      });
    }
  }
  return titles;
}

function checkTitle(
  path: string,
  entry: TestTitle,
  requirements: ReadonlyMap<string, DefinedRequirement>,
): Problem | undefined {
  const id = leadingRequirementId(entry.title);
  if (id === undefined) {
    return undefined;
  }
  const requirement = requirements.get(id);
  if (requirement === undefined) {
    return createProblem(
      path,
      entry.line,
      `${id}: test title references a requirement that is not defined in any specification`,
    );
  }
  if (requirement.retired) {
    return createProblem(
      path,
      entry.line,
      `${id}: test title references a retired requirement (${requirement.path}:${String(requirement.line)})`,
    );
  }
  return undefined;
}

/** Checks that test titles starting with a requirement ID reference a defined, non-retired ID. */
export function checkTestTitles(
  files: readonly SourceFile[],
  requirements: ReadonlyMap<string, DefinedRequirement>,
): readonly Problem[] {
  return files
    .flatMap((file) =>
      extractTestTitles(file.text).map((entry) => checkTitle(file.path, entry, requirements)),
    )
    .filter((problem): problem is Problem => problem !== undefined);
}

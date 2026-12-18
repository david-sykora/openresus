import * as ts from "typescript";

import type { RawComment } from "./directive.js";

const LINE_COMMENT_MARKER_LENGTH = 2;
const BLOCK_COMMENT_MARKER_LENGTH = 2;

function scriptKindOf(path: string): ts.ScriptKind {
  if (path.endsWith(".tsx")) {
    return ts.ScriptKind.TSX;
  }
  if (path.endsWith(".ts")) {
    return ts.ScriptKind.TS;
  }
  return ts.ScriptKind.JS;
}

/**
 * Tokens whose leading trivia is not trivia: the text of a JSX element is
 * content, so `// text` inside it is not a comment.
 */
function hasNoTrivia(kind: ts.SyntaxKind): boolean {
  return (
    kind === ts.SyntaxKind.JsxText ||
    kind === ts.SyntaxKind.JsxTextAllWhiteSpaces ||
    kind === ts.SyntaxKind.SyntaxList ||
    (kind >= ts.SyntaxKind.FirstJSDocNode && kind <= ts.SyntaxKind.LastJSDocNode)
  );
}

function toRawComment(sourceFile: ts.SourceFile, range: ts.CommentRange): RawComment {
  const text = sourceFile.text;
  const line = sourceFile.getLineAndCharacterOfPosition(range.pos).line + 1;
  if (range.kind === ts.SyntaxKind.SingleLineCommentTrivia) {
    return {
      style: "line",
      body: text.slice(range.pos + LINE_COMMENT_MARKER_LENGTH, range.end),
      line,
    };
  }
  const terminated = text.endsWith("*/", range.end);
  return {
    style: "block",
    body: text.slice(
      range.pos + BLOCK_COMMENT_MARKER_LENGTH,
      terminated ? range.end - BLOCK_COMMENT_MARKER_LENGTH : range.end,
    ),
    line,
  };
}

/**
 * Returns every real comment of a TypeScript or JavaScript file. The file is
 * parsed with the TypeScript compiler, whose scanner decides what is a
 * comment, so text inside string, template and regular expression literals
 * and JSX text is ignored. Every comment is trivia in front of some token (the
 * end-of-file token included), either on the line of the previous token
 * (trailing) or after it (leading), so all tokens are visited.
 */
export function extractScriptComments(path: string, text: string): readonly RawComment[] {
  const sourceFile = ts.createSourceFile(
    path,
    text,
    ts.ScriptTarget.Latest,
    true,
    scriptKindOf(path),
  );
  const seen = new Set<number>();
  const comments: RawComment[] = [];

  const visit = (node: ts.Node): void => {
    const children = node.getChildren(sourceFile);
    if (children.length === 0 && !hasNoTrivia(node.kind)) {
      const start = node.getFullStart();
      const ranges = [
        ...(ts.getLeadingCommentRanges(text, start) ?? []),
        ...(ts.getTrailingCommentRanges(text, start) ?? []),
      ];
      for (const range of ranges) {
        if (!seen.has(range.pos)) {
          seen.add(range.pos);
          comments.push(toRawComment(sourceFile, range));
        }
      }
    }
    if (!hasNoTrivia(node.kind) || node.kind === ts.SyntaxKind.SyntaxList) {
      children.forEach(visit);
    }
  };
  visit(sourceFile);
  return comments.sort((left, right) => left.line - right.line);
}

interface CssScanState {
  readonly text: string;
  readonly comments: RawComment[];
  index: number;
  line: number;
}

function advanceTo(state: CssScanState, end: number): void {
  const stop = Math.min(end, state.text.length);
  for (let position = state.index; position < stop; position += 1) {
    if (state.text.charAt(position) === "\n") {
      state.line += 1;
    }
  }
  state.index = stop;
}

function skipString(state: CssScanState): void {
  const quote = state.text.charAt(state.index);
  let position = state.index + 1;
  while (position < state.text.length) {
    const character = state.text.charAt(position);
    if (character === "\\") {
      position += 2;
    } else if (character === quote) {
      position += 1;
      break;
    } else if (character === "\n") {
      // An unescaped newline ends a string in CSS (a "bad string").
      break;
    } else {
      position += 1;
    }
  }
  advanceTo(state, position);
}

function skipUnquotedUrl(state: CssScanState): boolean {
  const match = /^url\(\s*(?!["'\s])/i.exec(state.text.slice(state.index, state.index + 64));
  if (match === null) {
    return false;
  }
  const close = state.text.indexOf(")", state.index);
  advanceTo(state, close === -1 ? state.text.length : close + 1);
  return true;
}

function readBlockComment(state: CssScanState): void {
  const bodyStart = state.index + BLOCK_COMMENT_MARKER_LENGTH;
  const close = state.text.indexOf("*/", bodyStart);
  const bodyEnd = close === -1 ? state.text.length : close;
  state.comments.push({
    style: "block",
    body: state.text.slice(bodyStart, bodyEnd),
    line: state.line,
  });
  advanceTo(state, close === -1 ? state.text.length : close + BLOCK_COMMENT_MARKER_LENGTH);
}

/**
 * Returns every block comment of a CSS file. Quoted strings and unquoted
 * `url(...)` tokens are skipped, so `/*` inside them does not start a comment.
 */
export function extractCssComments(text: string): readonly RawComment[] {
  const state: CssScanState = { text, comments: [], index: 0, line: 1 };
  while (state.index < text.length) {
    const character = text.charAt(state.index);
    if (text.startsWith("/*", state.index)) {
      readBlockComment(state);
    } else if (character === '"' || character === "'") {
      skipString(state);
    } else if ((character === "u" || character === "U") && skipUnquotedUrl(state)) {
      continue;
    } else {
      advanceTo(state, state.index + 1);
    }
  }
  return state.comments;
}

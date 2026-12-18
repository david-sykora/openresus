import { extractCssComments, extractScriptComments } from "./comments.js";
import { classifyComment } from "./directive.js";

import type { PragmaTool, RawComment, SuppressionTool } from "./directive.js";
import type { Problem } from "./problem.js";

/**
 * An allowed-form suppression comment, an inline configuration comment or a coverage pragma found
 * in a file. The last two have the comment text as their reason.
 */
export interface Suppression {
  readonly file: string;
  readonly line: number;
  readonly tool: SuppressionTool | PragmaTool;
  readonly rule: string;
  readonly reason: string;
}

/** The suppressions and problems found in one file. */
export interface FileScan {
  readonly suppressions: readonly Suppression[];
  readonly problems: readonly Problem[];
}

const SCRIPT_EXTENSIONS: readonly string[] = [".ts", ".tsx", ".js", ".mjs", ".cjs"];
const CSS_EXTENSION = ".css";

/** Returns true for the file types that are scanned. Generated files are included. */
export function isScannedPath(path: string): boolean {
  return path.endsWith(CSS_EXTENSION) || SCRIPT_EXTENSIONS.some((ext) => path.endsWith(ext));
}

function commentsOf(path: string, text: string): readonly RawComment[] {
  return path.endsWith(CSS_EXTENSION)
    ? extractCssComments(text)
    : extractScriptComments(path, text);
}

/** Finds every suppression comment of a file and classifies it. */
export function scanFile(path: string, text: string): FileScan {
  const suppressions: Suppression[] = [];
  const problems: Problem[] = [];
  for (const comment of commentsOf(path, text)) {
    const result = classifyComment(comment);
    if (result.kind === "allowed") {
      suppressions.push({
        file: path,
        line: comment.line,
        tool: result.tool,
        rule: result.rule,
        reason: result.reason,
      });
    } else if (result.kind === "pragma" && !path.endsWith(CSS_EXTENSION)) {
      // Inline ESLint configuration and coverage pragmas mean something only in script files; a
      // stylesheet comment that starts with the same words is only a comment.
      suppressions.push({
        file: path,
        line: comment.line,
        tool: result.tool,
        rule: result.rule,
        reason: result.text,
      });
    } else if (result.kind === "rejected") {
      problems.push({ path, line: comment.line, message: result.message });
    }
  }
  return { suppressions, problems };
}

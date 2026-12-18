import { isBinaryPath, isMarkdownPath } from "./file-kinds.js";
import { findBrokenLinks } from "./link-check.js";
import { headingAnchors, maskCode } from "./markdown-text.js";
import { compareProblems } from "./problem.js";
import { findScriptProblems } from "./script-check.js";

import type { LinkContext } from "./link-check.js";
import type { CheckProblem } from "./problem.js";

/** File access of the check, injected so that it runs on an in-memory tree in the tests. */
export interface CheckSystem {
  /** The tracked files of the published tree, with `/` separators, that still exist. */
  readonly listFiles: () => readonly string[];
  /** Text of a file, or `undefined` when it does not exist. */
  readonly readTextFile: (path: string) => string | undefined;
}

/** What one run of the check found. */
export interface CheckResult {
  readonly problems: readonly CheckProblem[];
  readonly fileCount: number;
}

const PACKAGE_JSON = "package.json";

function createLinkContext(system: CheckSystem, files: readonly string[]): LinkContext {
  const anchors = new Map<string, ReadonlySet<string>>();
  return {
    files: new Set(files),
    anchorsOf: (path: string): ReadonlySet<string> => {
      const cached = anchors.get(path) ?? headingAnchors(maskCode(system.readTextFile(path) ?? ""));
      anchors.set(path, cached);
      return cached;
    },
  };
}

/**
 * Checks every relative link of the Markdown files and every file that a script of the root
 * `package.json` names: a file, folder or heading that is not there is a problem.
 *
 * @param system - The files and their text.
 * @returns The problems, sorted, and the number of files.
 */
export function checkLinks(system: CheckSystem): CheckResult {
  const files = system.listFiles();
  const context = createLinkContext(system, files);
  const problems: CheckProblem[] = [];
  for (const path of files.filter((file) => !isBinaryPath(file))) {
    if (isMarkdownPath(path)) {
      for (const finding of findBrokenLinks(path, system.readTextFile(path) ?? "", context)) {
        problems.push({ path, line: finding.line, rule: "broken-link", message: finding.message });
      }
    } else if (path === PACKAGE_JSON) {
      for (const finding of findScriptProblems(system.readTextFile(path) ?? "", context.files)) {
        problems.push({ path, line: finding.line, rule: "script-file", message: finding.message });
      }
    }
  }
  return { problems: problems.sort(compareProblems), fileCount: files.length };
}

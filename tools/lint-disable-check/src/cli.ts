import { parseAllowlist } from "./allowlist.js";
import { LintDisableCheckError } from "./errors.js";
import { matchAllowlist } from "./match.js";
import { compareProblems, formatProblem } from "./problem.js";
import { isScannedPath, scanFile } from "./scan.js";

import type { Problem } from "./problem.js";
import type { Suppression } from "./scan.js";
import type { SystemAccess } from "./system.js";

/** Repository-relative path of the allowlist of approved suppressions. */
export const ALLOWLIST_PATH = "tools/eslint-disable-allowlist.json";

/** Process exit codes: 0 = clean, 1 = problems found, 2 = usage or configuration error. */
export type ExitCode = 0 | 1 | 2;

/** Inputs of one run of the check. */
export interface CliInput {
  readonly args: readonly string[];
  readonly system: SystemAccess;
  readonly writeOut: (line: string) => void;
}

const USAGE = "Usage: lint-disable-check (takes no arguments)";

function readRequired(system: SystemAccess, path: string): string {
  const text = system.readTextFile(path);
  if (text === undefined) {
    throw new LintDisableCheckError(`cannot read ${path}`);
  }
  return text;
}

interface Analysis {
  readonly problems: readonly Problem[];
  readonly fileCount: number;
  readonly suppressionCount: number;
}

function analyse(system: SystemAccess): Analysis {
  const entries = parseAllowlist(ALLOWLIST_PATH, readRequired(system, ALLOWLIST_PATH));
  const files = system.listFiles().filter(isScannedPath);
  const suppressions: Suppression[] = [];
  const problems: Problem[] = [];
  for (const path of files) {
    const scan = scanFile(path, readRequired(system, path));
    suppressions.push(...scan.suppressions);
    problems.push(...scan.problems);
  }
  problems.push(...matchAllowlist(suppressions, entries, ALLOWLIST_PATH));
  return { problems, fileCount: files.length, suppressionCount: suppressions.length };
}

/**
 * Runs the check and returns the process exit code:
 * 0 = clean, 1 = problems found, 2 = usage or configuration error.
 */
export function runCli(input: CliInput): ExitCode {
  try {
    if (input.args.length > 0) {
      throw new LintDisableCheckError(USAGE);
    }
    const analysis = analyse(input.system);
    const problems = [...analysis.problems].sort(compareProblems);
    for (const problem of problems) {
      input.writeOut(formatProblem(problem));
    }
    if (problems.length > 0) {
      input.writeOut(`lint-disable-check: ${String(problems.length)} problem(s)`);
      return 1;
    }
    input.writeOut(
      `lint-disable-check: clean (${String(analysis.fileCount)} file(s), ${String(analysis.suppressionCount)} suppression(s))`,
    );
    return 0;
  } catch (error: unknown) {
    // Usage and configuration problems are reported as a readable message with
    // exit code 2; anything else is a defect in the tool and is rethrown.
    if (error instanceof LintDisableCheckError) {
      input.writeOut(`lint-disable-check: ${error.message}`);
      return 2;
    }
    throw error;
  }
}

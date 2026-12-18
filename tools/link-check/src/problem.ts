/** One finding: a file, a line and the rule it breaks. */
export interface CheckProblem {
  readonly path: string;
  readonly line: number;
  /** Short name of the rule, for example `broken-link`. */
  readonly rule: string;
  readonly message: string;
}

/** Orders problems by path, line and rule so the output is the same on every run. */
export function compareProblems(left: CheckProblem, right: CheckProblem): number {
  if (left.path !== right.path) {
    return left.path < right.path ? -1 : 1;
  }
  if (left.line !== right.line) {
    return left.line - right.line;
  }
  return left.rule < right.rule ? -1 : left.rule > right.rule ? 1 : 0;
}

/** `path:line: [rule] message`, the form every check of this repository prints. */
export function formatProblem(problem: CheckProblem): string {
  return `${problem.path}:${String(problem.line)}: [${problem.rule}] ${problem.message}`;
}

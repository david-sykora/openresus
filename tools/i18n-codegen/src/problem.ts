/** One finding of the catalogue check; `path` is repository-relative with forward slashes. */
export interface Problem {
  readonly path: string;
  readonly message: string;
}

/** Formats a problem as `path: message`. */
export function formatProblem(problem: Problem): string {
  return `${problem.path}: ${problem.message}`;
}

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/** Orders problems by path and message so the output is stable. */
export function compareProblems(left: Problem, right: Problem): number {
  const byPath = compareText(left.path, right.path);
  return byPath === 0 ? compareText(left.message, right.message) : byPath;
}

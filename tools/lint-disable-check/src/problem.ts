/** One finding of the check. Lines are 1-based; a finding about a whole file has no line. */
export interface Problem {
  readonly path: string;
  readonly line: number | undefined;
  readonly message: string;
}

/** Formats a problem as `path:line: message`, or `path: message` without a line. */
export function formatProblem(problem: Problem): string {
  const location =
    problem.line === undefined ? problem.path : `${problem.path}:${String(problem.line)}`;
  return `${location}: ${problem.message}`;
}

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/** Orders problems by path, line (file-wide findings first) and message so output is stable. */
export function compareProblems(left: Problem, right: Problem): number {
  const byPath = compareText(left.path, right.path);
  if (byPath !== 0) {
    return byPath;
  }
  const byLine = (left.line ?? 0) - (right.line ?? 0);
  if (byLine !== 0) {
    return byLine;
  }
  return compareText(left.message, right.message);
}

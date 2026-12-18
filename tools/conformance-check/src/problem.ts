/** One finding of the conformance check. Lines are 1-based. */
export interface Problem {
  readonly path: string;
  readonly line: number;
  readonly message: string;
}

/** Creates a problem. */
export function createProblem(path: string, line: number, message: string): Problem {
  return { path, line, message };
}

/** Formats a problem as `path:line: message`. */
export function formatProblem(problem: Problem): string {
  return `${problem.path}:${String(problem.line)}: ${problem.message}`;
}

/** Orders problems by path, line and message so output is stable. */
export function compareProblems(left: Problem, right: Problem): number {
  if (left.path !== right.path) {
    return left.path < right.path ? -1 : 1;
  }
  if (left.line !== right.line) {
    return left.line - right.line;
  }
  if (left.message === right.message) {
    return 0;
  }
  return left.message < right.message ? -1 : 1;
}

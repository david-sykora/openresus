import { checkLinks } from "./check.js";
import { formatProblem } from "./problem.js";

import type { CheckSystem } from "./check.js";

/** Process exit codes: 0 = clean, 1 = problems, 2 = usage error. */
export type ExitCode = 0 | 1 | 2;

/** Inputs of one run of the command. */
export interface CliInput {
  readonly args: readonly string[];
  readonly system: CheckSystem;
  readonly writeOut: (line: string) => void;
}

/**
 * Runs the link check and prints every problem with its file and line.
 *
 * @param input - The arguments (none), the file access and the output.
 * @returns 0 when every link resolves, 1 for problems, 2 for a usage error.
 */
export function runCli(input: CliInput): ExitCode {
  if (input.args.length > 0) {
    input.writeOut("link-check: Usage: link-check (takes no arguments)");
    return 2;
  }
  const result = checkLinks(input.system);
  for (const problem of result.problems) {
    input.writeOut(formatProblem(problem));
  }
  const count = `${String(result.fileCount)} files`;
  if (result.problems.length > 0) {
    input.writeOut(`link-check: ${String(result.problems.length)} problem(s) in ${count}`);
    return 1;
  }
  input.writeOut(`link-check: clean (${count})`);
  return 0;
}

import { MAX_VITEST_WORKERS, verifyChecks } from "./checks.js";
import { JOBS_VARIABLE, parseJobBudget, VerifyJobsError } from "./jobs.js";
import { LINT_THREADS_VARIABLE, LintThreadsError, resolveLintThreads } from "./lint-threads.js";
import { runChecks } from "./runner.js";

import type { RunnerDeps } from "./runner.js";

/** Exit code of a runner that could not start its checks. */
export const EXIT_CONFIGURATION = 2;

/** What the command line edge provides. */
export interface VerifyCliContext extends RunnerDeps {
  /** Environment variables, normally `process.env`. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Cores the process may use, normally `os.availableParallelism()`. */
  readonly availableParallelism: number;
  /** Memory the process may use in bytes (total memory or cgroup limit), for the lint threads. */
  readonly memoryBytes: number;
  /** Writes one piece of text to the error output. */
  readonly writeError: (text: string) => void;
}

/**
 * Workers for `test:coverage`: at most {@link MAX_VITEST_WORKERS} and the one fewer than the cores
 * that Vitest uses itself, at least 1; `undefined` when the caller sets `VITEST_MAX_WORKERS`, which
 * then decides.
 */
function vitestWorkersOf(context: VerifyCliContext): number | undefined {
  if (context.env["VITEST_MAX_WORKERS"] !== undefined) {
    return undefined;
  }
  return Math.max(1, Math.min(MAX_VITEST_WORKERS, context.availableParallelism - 1));
}

/**
 * `pnpm verify`: runs all checks at the same time within the job budget.
 *
 * @returns 0 when every check passed, 1 when one failed, {@link EXIT_CONFIGURATION} when `VERIFY_JOBS` or `LINT_THREADS` is invalid.
 */
export async function verifyMain(context: VerifyCliContext): Promise<number> {
  let budget: number;
  let lintThreads: number;
  try {
    budget = parseJobBudget(context.env["VERIFY_JOBS"], context.availableParallelism);
    lintThreads = resolveLintThreads({
      env: context.env,
      availableParallelism: context.availableParallelism,
      memoryBytes: context.memoryBytes,
    });
  } catch (error: unknown) {
    // An invalid VERIFY_JOBS or LINT_THREADS stops the run before any check starts.
    if (error instanceof VerifyJobsError || error instanceof LintThreadsError) {
      context.writeError(`${error.message}\n`);
      return EXIT_CONFIGURATION;
    }
    throw error;
  }
  const vitestWorkers = vitestWorkersOf(context);
  const checks = verifyChecks(lintThreads, vitestWorkers);
  context.write(
    `verify: ${String(checks.length)} checks, job budget ${String(budget)} (${JOBS_VARIABLE} overrides), lint threads ${String(lintThreads)} (${LINT_THREADS_VARIABLE} overrides), vitest workers ${String(vitestWorkers ?? "from VITEST_MAX_WORKERS")}\n`,
  );
  const summary = await runChecks(checks, budget, context);
  return summary.exitCode;
}

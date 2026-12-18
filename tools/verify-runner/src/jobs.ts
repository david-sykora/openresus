import { z } from "zod";

import type { CheckThreads } from "./checks.js";

/** Name of the environment variable that overrides the job budget. */
export const JOBS_VARIABLE = "VERIFY_JOBS";

const JobsSchema = z.string().regex(/^\d+$/u).transform(Number).pipe(z.int().min(1));

/** The value of `VERIFY_JOBS` is not a whole number of at least 1. */
export class VerifyJobsError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "VerifyJobsError";
  }
}

/**
 * Default job budget: one unit per core the process may use, at least 1. A check that
 * keeps one thread busy costs 1 unit; a check with its own worker pool costs {@link costOf}.
 */
export function defaultJobBudget(availableParallelism: number): number {
  return Math.max(1, Math.floor(availableParallelism));
}

/**
 * Job budget: `VERIFY_JOBS` when set, otherwise {@link defaultJobBudget}.
 *
 * @throws {VerifyJobsError} When `VERIFY_JOBS` is not a whole number of at least 1.
 */
export function parseJobBudget(value: string | undefined, availableParallelism: number): number {
  if (value === undefined) {
    return defaultJobBudget(availableParallelism);
  }
  const result = JobsSchema.safeParse(value);
  if (!result.success) {
    throw new VerifyJobsError(
      `${JOBS_VARIABLE} must be a whole number of at least 1, got "${value}".`,
    );
  }
  return result.data;
}

/**
 * Units of the budget a check occupies while it runs: 1 for a single-threaded check, its thread
 * count for a check started with a fixed number of threads, half the budget (rounded up, at least
 * 1) for a check that starts its own workers. No check costs more than the whole budget, so on a
 * small machine every check still runs (alone if it has to).
 */
export function costOf(threads: CheckThreads, budget: number): number {
  if (threads === "single") {
    return 1;
  }
  if (threads === "pool") {
    return Math.min(budget, Math.max(1, Math.ceil(budget / 2)));
  }
  return Math.min(budget, Math.max(1, Math.floor(threads)));
}

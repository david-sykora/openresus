import { costOf } from "./jobs.js";
import { formatBlock, formatSummary, passed } from "./report.js";

import type { CheckDefinition } from "./checks.js";
import type { CheckResult } from "./report.js";

/** What a finished process leaves: its exit code and everything it printed. */
export interface ProcessOutcome {
  readonly exitCode: number;
  readonly output: string;
}

/** The edges of the runner: starting a process, the time and the output. */
export interface RunnerDeps {
  /** Runs one check to its end. It resolves also when the check fails; it only rejects when the process cannot start. */
  readonly runProcess: (check: CheckDefinition) => Promise<ProcessOutcome>;
  /** Monotonic time in milliseconds. */
  readonly now: () => number;
  /** Writes one piece of text to the output. A block is written in a single call. */
  readonly write: (text: string) => void;
}

/** The result of {@link runChecks}. */
export interface RunSummary {
  /** One result per check, in the order of the definitions. */
  readonly results: readonly CheckResult[];
  /** 0 when every check passed, otherwise 1. */
  readonly exitCode: number;
}

async function runOne(check: CheckDefinition, deps: RunnerDeps): Promise<CheckResult> {
  const started = deps.now();
  try {
    const outcome = await deps.runProcess(check);
    return {
      name: check.name,
      exitCode: outcome.exitCode,
      durationMs: deps.now() - started,
      output: outcome.output,
    };
  } catch (error: unknown) {
    // The process could not be started: that is a failure of this check, the others still run.
    const reason = error instanceof Error ? error.message : String(error);
    return {
      name: check.name,
      exitCode: 1,
      durationMs: deps.now() - started,
      output: `Could not run the check: ${reason}`,
    };
  }
}

/**
 * Runs the checks at the same time within a budget of cost units. A check starts when
 * its cost fits in what is left of the budget; a check that costs more than the whole budget
 * runs alone. All checks run to the end, whatever the others do. Each finished check is written as
 * one block; the summary comes last.
 *
 * @param checks - The checks in the order they should start.
 * @param budget - Cost units that may be in use at the same time, at least 1.
 */
export async function runChecks(
  checks: readonly CheckDefinition[],
  budget: number,
  deps: RunnerDeps,
): Promise<RunSummary> {
  const startedAt = deps.now();
  const results = new Map<number, CheckResult>();
  const running = new Set<Promise<void>>();
  let used = 0;
  let next = 0;
  while (next < checks.length || running.size > 0) {
    const check = checks.at(next);
    const cost = check === undefined ? 0 : costOf(check.threads, budget);
    if (check === undefined || (used + cost > budget && running.size > 0)) {
      await Promise.race(running);
      continue;
    }
    const index = next;
    next += 1;
    used += cost;
    const promise: Promise<void> = runOne(check, deps).then((result) => {
      results.set(index, result);
      deps.write(formatBlock(result));
      used -= cost;
      running.delete(promise);
    });
    running.add(promise);
  }
  const finished = checks.flatMap((_check, index) => {
    const result = results.get(index);
    return result === undefined ? [] : [result];
  });
  deps.write(formatSummary(finished, deps.now() - startedAt));
  return { results: finished, exitCode: finished.every(passed) ? 0 : 1 };
}

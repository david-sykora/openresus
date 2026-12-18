/**
 * How many cores a check keeps busy: `single` (one thread), `pool` (its own pool of worker
 * processes, sized by the tool itself) or a whole number of threads the check is told to use.
 */
export type CheckThreads = "single" | "pool" | number;

/** One check of `pnpm verify`: a `pnpm` script with its arguments. */
export interface CheckDefinition {
  /** Name in the output and in the summary. */
  readonly name: string;
  /** Arguments of `pnpm`: the script name and what follows it. */
  readonly pnpmArguments: readonly string[];
  /**
   * `single`: one busy thread (`tsc`, a codegen check). `pool`: starts its own worker threads or
   * processes (Vitest), so it counts for a share of the job budget. A number: the check is started
   * with that many threads (ESLint, `--concurrency` of the lint launcher) and costs that many units.
   */
  readonly threads: CheckThreads;
}

/**
 * Most Vitest workers `pnpm verify` starts: the half of the 32-core job budget that the
 * check costs. Vitest's own default of 31 workers beside both browser suites on 8 workers each ran
 * three timing-sensitive tests over their limit in 2 of 7 gates (`docs/standards/testing.md`).
 */
export const MAX_VITEST_WORKERS = 16;

/**
 * Every check of `pnpm verify`, the slowest first, so that the longest one does not start
 * last. `lintThreads` is the thread count of the `lint` check (`lint-threads.ts`), counted in its job
 * cost.
 * `vitestWorkers` is the number of workers that `test:coverage` is told to use (`--maxWorkers`),
 * `undefined` to leave it to Vitest (`VITEST_MAX_WORKERS` or its default).
 */
export function verifyChecks(
  lintThreads: number,
  vitestWorkers?: number,
): readonly CheckDefinition[] {
  const testArguments =
    vitestWorkers === undefined
      ? ["test:coverage"]
      : ["test:coverage", `--maxWorkers=${String(vitestWorkers)}`];
  return [
    { name: "test:coverage", pnpmArguments: testArguments, threads: "pool" },
    { name: "lint", pnpmArguments: ["lint"], threads: lintThreads },
    { name: "typecheck", pnpmArguments: ["typecheck"], threads: "single" },
    { name: "format:check", pnpmArguments: ["format:check"], threads: "single" },
    { name: "lint:css", pnpmArguments: ["lint:css"], threads: "single" },
    { name: "lint:disables", pnpmArguments: ["lint:disables"], threads: "single" },
    { name: "playwright:check", pnpmArguments: ["playwright:check"], threads: "single" },
    { name: "i18n:check", pnpmArguments: ["i18n:check"], threads: "single" },
    { name: "layout:check", pnpmArguments: ["layout:check"], threads: "single" },
    { name: "data:check", pnpmArguments: ["data:check"], threads: "single" },
    { name: "waveforms:check", pnpmArguments: ["waveforms:check"], threads: "single" },
    { name: "brand-guard", pnpmArguments: ["brand-guard", "files"], threads: "single" },
    { name: "conformance:check", pnpmArguments: ["conformance:check"], threads: "single" },
    { name: "links:check", pnpmArguments: ["links:check"], threads: "single" },
    { name: "deps:check", pnpmArguments: ["deps:check"], threads: "single" },
    { name: "licenses:check", pnpmArguments: ["licenses:check"], threads: "single" },
  ];
}

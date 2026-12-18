import { z } from "zod";

/** Name of the environment variable that overrides the number of lint threads. */
export const LINT_THREADS_VARIABLE = "LINT_THREADS";

/** Most threads the lint uses by default (more did not fit the memory of a 62 GB machine). */
export const MAX_DEFAULT_LINT_THREADS = 4;

/** Heap limit of every lint thread in MB; a larger `--max-old-space-size` of the caller wins. */
export const LINT_HEAP_MB = 16_384;

const BYTES_PER_GB = 1024 ** 3;

/**
 * Peak memory of the whole lint process in GB for 1 to 4 threads, measured on a machine with 32
 * cores. Every ESLint thread builds its own type-aware program, so the peak grows with the thread
 * count.
 */
const MEASURED_PEAK_GB: readonly number[] = [9.1, 17.6, 23, 25.3];

/** Memory that must be there on top of the measured peak. */
const MEMORY_MARGIN = 1.25;

/**
 * Memory in GB that the rest of a `pnpm gate` takes beside the lint (`test:coverage` and the other
 * checks, both browser suites, the visual container): the memory of the measured machine (62.8 GB)
 * minus the lowest available memory during a gate minus the peak of the lint. The worst gate of five
 * each: 62.8 - 5.8 - 25.3 = 31.7 GB with Playwright on 6 workers and four lint threads, 62.8 - 9.0 -
 * 23.0 = 30.7 GB on 8 workers and three, and 62.8 - 6.7 - 23.0 = 33.1 GB on 8 workers, three lint
 * threads and 16 Vitest workers (the final configuration). It is subtracted before the peaks are
 * compared, so a machine that could hold the lint but not the lint beside a gate gets fewer threads.
 * Measure it again when the Playwright worker count changes.
 */
export const GATE_MEMORY_RESERVE_GB = 33;

const LintThreadsSchema = z.string().regex(/^\d+$/u).transform(Number).pipe(z.int().min(1));
/** Node accepts the dash or the underscore in every place of an option name in `NODE_OPTIONS`. */
const HEAP_OPTION_PATTERN = /--max[-_]old[-_]space[-_]size=(\d+)/gu;

/** The value of `LINT_THREADS` is not a whole number of at least 1. */
export class LintThreadsError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "LintThreadsError";
  }
}

/** What the lint thread count is computed from. */
export interface LintThreadsInput {
  /** Environment variables, normally `process.env`. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Cores the process may use, normally `os.availableParallelism()`. */
  readonly availableParallelism: number;
  /** Memory the process may use in bytes: the total memory or its cgroup limit, the smaller. */
  readonly memoryBytes: number;
}

/**
 * Default thread count: as many threads as the memory holds (the measured peak of that count plus a
 * margin, after the {@link GATE_MEMORY_RESERVE_GB} of the rest of a gate), at most
 * {@link MAX_DEFAULT_LINT_THREADS} and half the cores (the rule of ESLint's own `auto`), at least
 * 1. A machine with too little memory gets one thread, the lint of before.
 */
export function defaultLintThreads(availableParallelism: number, memoryBytes: number): number {
  const memoryGb = memoryBytes / BYTES_PER_GB - GATE_MEMORY_RESERVE_GB;
  const fitting = MEASURED_PEAK_GB.filter((peak) => peak * MEMORY_MARGIN <= memoryGb).length;
  const byCores = Math.floor(availableParallelism / 2);
  return Math.max(1, Math.min(MAX_DEFAULT_LINT_THREADS, fitting, byCores));
}

/**
 * Number of lint threads: `LINT_THREADS` when set, otherwise {@link defaultLintThreads}. The verify
 * runner (job cost) and the lint launcher call this with the same input and get the same number.
 *
 * @throws {LintThreadsError} When `LINT_THREADS` is not a whole number of at least 1.
 */
export function resolveLintThreads(input: LintThreadsInput): number {
  const value = input.env["LINT_THREADS"];
  if (value === undefined) {
    return defaultLintThreads(input.availableParallelism, input.memoryBytes);
  }
  const result = LintThreadsSchema.safeParse(value);
  if (!result.success) {
    throw new LintThreadsError(
      `${LINT_THREADS_VARIABLE} must be a whole number of at least 1, got "${value}".`,
    );
  }
  return result.data;
}

/**
 * Heap limit in MB for every lint thread: {@link LINT_HEAP_MB}, or the largest
 * `--max-old-space-size` (or `--max_old_space_size`) in the caller's `NODE_OPTIONS` when that is
 * larger, so a caller that raises the heap is never lowered by the launcher.
 */
export function lintHeapMb(nodeOptions: string | undefined): number {
  const requested = [...(nodeOptions ?? "").matchAll(HEAP_OPTION_PATTERN)].map((match) =>
    Number(match[1]),
  );
  return Math.max(LINT_HEAP_MB, ...requested);
}

/** The program and arguments that run ESLint (the former `lint` script, plus the thread count). */
export interface LintCommand {
  readonly program: string;
  readonly args: readonly string[];
}

/**
 * Builds `node --max-old-space-size=<mb> node_modules/eslint/bin/eslint.js . --max-warnings 0
 * --concurrency <n>`.
 */
export function lintCommand(
  execPath: string,
  threads: number,
  nodeOptions: string | undefined,
): LintCommand {
  return {
    program: execPath,
    args: [
      `--max-old-space-size=${String(lintHeapMb(nodeOptions))}`,
      "node_modules/eslint/bin/eslint.js",
      ".",
      "--max-warnings",
      "0",
      "--concurrency",
      String(threads),
    ],
  };
}

/** Memory a process may use: the smaller of the machine's memory and its cgroup limit. */
export function usableMemoryBytes(
  totalBytes: number,
  constrainedBytes: number | undefined,
): number {
  const limit = constrainedBytes ?? 0;
  return limit > 0 && limit < totalBytes ? limit : totalBytes;
}

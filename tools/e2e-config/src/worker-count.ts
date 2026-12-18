import { z } from "zod";

import { E2eConfigError } from "./e2e-config-error.js";

/**
 * Playwright workers on a machine that was not measured and in CI. With `pnpm e2e`,
 * `pnpm e2e:visual` and `pnpm verify` running at the same time on 16 cores, four workers failed in
 * 2 of 5 runs, three in 1 of 5, and two passed 5 of 5.
 */
export const DEFAULT_WORKER_COUNT = 2;

/**
 * Most workers the default gives a machine: the count that passed five full gates and the visual
 * stability run on the proven machine (the numbers below are the measured values and this comment
 * is their record). Twelve workers failed three of four gates and left 2.5 GB of memory for the
 * other processes of the machine at the lowest; eight passed 5 of 5.
 */
export const PROVEN_WORKER_COUNT = 8;

/** Cores of the machine that proved {@link PROVEN_WORKER_COUNT}. */
export const PROVEN_CORES = 32;

/** Memory in GiB of that machine (62.8 GiB; a machine with 62 GiB counts as the same). */
export const PROVEN_MEMORY_GB = 62;

/** Name of the environment variable that overrides the default number of workers. */
export const WORKER_COUNT_VARIABLE = "E2E_WORKERS";

const BYTES_PER_GB = 1024 ** 3;

const WorkerCountSchema = z.string().regex(/^\d+$/u).transform(Number).pipe(z.int().min(1));

/** What the default worker count is computed from. */
export interface WorkerMachine {
  /** Cores the process may use, normally `os.availableParallelism()`. */
  readonly availableParallelism: number;
  /** Memory the process may use in bytes: the total memory or the limit of its cgroup, the smaller. */
  readonly memoryBytes: number;
}

/** What {@link resolveWorkerCount} needs. */
export interface WorkerCountInput {
  /** Environment variables, normally `process.env`. */
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly machine: WorkerMachine;
}

/**
 * Default number of workers for a machine: the proven count scaled by the smaller of its share of
 * the proven cores and of the proven memory, rounded down, so a machine never gets more workers
 * per core or per GiB than the proven one. It is never below
 * {@link DEFAULT_WORKER_COUNT} and never above {@link PROVEN_WORKER_COUNT}, so a machine with more
 * resources than the proven one gets the proven count, and a small or unknown one gets 2.
 *
 * @param machine - Cores and memory the process may use.
 */
export function defaultWorkerCount(machine: WorkerMachine): number {
  const coreShare = machine.availableParallelism / PROVEN_CORES;
  const memoryShare = machine.memoryBytes / BYTES_PER_GB / PROVEN_MEMORY_GB;
  const scaled = Math.floor(PROVEN_WORKER_COUNT * Math.min(coreShare, memoryShare));
  return Math.max(DEFAULT_WORKER_COUNT, Math.min(PROVEN_WORKER_COUNT, scaled));
}

/**
 * Reads the number of Playwright workers from `E2E_WORKERS`: a whole number of at least 1.
 *
 * @param value - Value of `E2E_WORKERS`, `undefined` when it is not set.
 * @param fallback - The count when the variable is not set.
 * @throws {E2eConfigError} When the value is not a whole number of at least 1.
 */
export function parseWorkerCount(value: string | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  const result = WorkerCountSchema.safeParse(value);
  if (!result.success) {
    throw new E2eConfigError(
      `${WORKER_COUNT_VARIABLE} must be a whole number of at least 1, got "${value}".`,
    );
  }
  return result.data;
}

/**
 * Number of Playwright workers: `E2E_WORKERS` when it is set, otherwise
 * {@link DEFAULT_WORKER_COUNT} in CI (`CI` is not empty) and {@link defaultWorkerCount} elsewhere.
 * The variable is checked in CI too, so an invalid value fails at start everywhere.
 *
 * @param input - The environment and the machine.
 * @throws {E2eConfigError} When `E2E_WORKERS` is not a whole number of at least 1.
 */
export function resolveWorkerCount(input: WorkerCountInput): number {
  const ci = input.env["CI"];
  const fallback =
    ci !== undefined && ci !== "" ? DEFAULT_WORKER_COUNT : defaultWorkerCount(input.machine);
  return parseWorkerCount(input.env["E2E_WORKERS"], fallback);
}

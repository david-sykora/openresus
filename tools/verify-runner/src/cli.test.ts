import { describe, expect, it } from "vitest";

import { verifyChecks } from "./checks.js";
import { EXIT_CONFIGURATION, verifyMain } from "./cli.js";

import type { VerifyCliContext } from "./cli.js";

const GB = 1024 ** 3;
const VERIFY_CHECKS = verifyChecks(1);

interface Recorded {
  readonly context: VerifyCliContext;
  readonly started: string[];
  readonly output: string[];
  readonly errors: string[];
}

function createContext(
  env: Readonly<Record<string, string | undefined>>,
  exitCode: number,
  availableParallelism = 4,
): Recorded {
  const started: string[] = [];
  const output: string[] = [];
  const errors: string[] = [];
  const context: VerifyCliContext = {
    env,
    availableParallelism,
    memoryBytes: 128 * GB,
    runProcess: (check) => {
      started.push(check.pnpmArguments.join(" "));
      return Promise.resolve({ exitCode, output: "" });
    },
    now: () => 0,
    write: (text) => {
      output.push(text);
    },
    writeError: (text) => {
      errors.push(text);
    },
  };
  return { context, started, output, errors };
}

describe("command", () => {
  it("runs every check and exits 0 when all pass", async () => {
    const recorded = createContext({}, 0);
    expect(await verifyMain(recorded.context)).toBe(0);
    expect(recorded.started).toHaveLength(VERIFY_CHECKS.length);
    expect(recorded.output[0]).toContain("job budget 4");
  });

  it("exits 1 when a check fails and still ran all of them", async () => {
    const recorded = createContext({ VERIFY_JOBS: "2" }, 1);
    expect(await verifyMain(recorded.context)).toBe(1);
    expect(recorded.started).toHaveLength(VERIFY_CHECKS.length);
    expect(recorded.output[0]).toContain("job budget 2");
  });

  it("an invalid VERIFY_JOBS stops before any check starts", async () => {
    const recorded = createContext({ VERIFY_JOBS: "0" }, 0);
    expect(await verifyMain(recorded.context)).toBe(EXIT_CONFIGURATION);
    expect(recorded.started).toEqual([]);
    expect(recorded.errors.join("")).toContain("VERIFY_JOBS");
  });

  it("an invalid LINT_THREADS stops before any check starts", async () => {
    const recorded = createContext({ LINT_THREADS: "0" }, 0);
    expect(await verifyMain(recorded.context)).toBe(EXIT_CONFIGURATION);
    expect(recorded.started).toEqual([]);
    expect(recorded.errors.join("")).toContain("LINT_THREADS");
  });

  it("the first line names the lint threads: from cores and memory, or from LINT_THREADS", async () => {
    // 4 cores allow 2 threads, 128 GB hold 4: the cores decide.
    const byCores = createContext({}, 0);
    await verifyMain(byCores.context);
    expect(byCores.output[0]).toContain("lint threads 2");
    const overridden = createContext({ LINT_THREADS: "3" }, 0);
    await verifyMain(overridden.context);
    expect(overridden.output[0]).toContain("lint threads 3");
  });

  it("test:coverage gets at most 16 workers, and one fewer than the cores on a small machine", async () => {
    const small = createContext({}, 0);
    await verifyMain(small.context);
    expect(small.started).toContain("test:coverage --maxWorkers=3");
    expect(small.output[0]).toContain("vitest workers 3");
    const large = createContext({}, 0, 32);
    await verifyMain(large.context);
    expect(large.started).toContain("test:coverage --maxWorkers=16");
    expect(large.output[0]).toContain("vitest workers 16");
    const single = createContext({}, 0, 1);
    await verifyMain(single.context);
    expect(single.started).toContain("test:coverage --maxWorkers=1");
  });

  it("VITEST_MAX_WORKERS of the caller leaves the worker count to Vitest", async () => {
    const recorded = createContext({ VITEST_MAX_WORKERS: "8" }, 0, 32);
    await verifyMain(recorded.context);
    expect(recorded.started).toContain("test:coverage");
    expect(recorded.output[0]).toContain("vitest workers from VITEST_MAX_WORKERS");
  });
});

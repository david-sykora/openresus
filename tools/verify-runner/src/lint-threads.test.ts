import { describe, expect, it } from "vitest";

import {
  GATE_MEMORY_RESERVE_GB,
  LINT_HEAP_MB,
  LintThreadsError,
  defaultLintThreads,
  lintCommand,
  lintHeapMb,
  resolveLintThreads,
  usableMemoryBytes,
} from "./lint-threads.js";

const GB = 1024 ** 3;

describe("lint threads from cores and memory", () => {
  it.each([
    // [cores, memory in GiB, threads]; the reserve of a gate (33) is subtracted first, and the
    // peaks times 1.25 are 11.4, 22, 28.75 and 31.6 GiB: the steps are at 44.4, 55, 61.75 and 64.6.
    [32, 65, 4],
    [32, 64.7, 4],
    [32, 64.5, 3],
    [32, 61.8, 3],
    [32, 61.7, 2],
    [32, 55.1, 2],
    [32, 54.9, 1],
    [32, 44.4, 1],
    [32, 7, 1],
    [32, 0.5, 1],
  ])("%i cores and %f GiB give %i threads", (cores, memoryGb, expected) => {
    expect(defaultLintThreads(cores, memoryGb * GB)).toBe(expected);
  });

  it("the reserve of the rest of a gate gives three threads on the machine with 32 cores and 62.8 GiB, and one up to 48 GB", () => {
    expect(GATE_MEMORY_RESERVE_GB).toBe(33);
    expect(defaultLintThreads(32, 67_426_017_280)).toBe(3);
    expect(defaultLintThreads(32, 32_000_000_000)).toBe(1);
    expect(defaultLintThreads(32, 48_000_000_000)).toBe(1);
  });

  it.each([
    [1, 1],
    [2, 1],
    [3, 1],
    [4, 2],
    [6, 3],
    [8, 4],
    [64, 4],
    [0, 1],
  ])(
    "%i cores with plenty of memory give %i threads (half the cores, 1 to 4)",
    (cores, expected) => {
      expect(defaultLintThreads(cores, 128 * GB)).toBe(expected);
    },
  );

  it("LINT_THREADS overrides the default, also above the cap", () => {
    const input = { availableParallelism: 32, memoryBytes: 62 * GB };
    expect(resolveLintThreads({ ...input, env: { LINT_THREADS: "1" } })).toBe(1);
    expect(resolveLintThreads({ ...input, env: { LINT_THREADS: "8" } })).toBe(8);
    expect(resolveLintThreads({ ...input, env: {} })).toBe(3);
    expect(resolveLintThreads({ env: {}, availableParallelism: 32, memoryBytes: 7 * GB })).toBe(1);
  });

  it.each(["0", "-1", "abc", "2.5", "", " 2"])("rejects LINT_THREADS=%j", (value) => {
    const input = { availableParallelism: 32, memoryBytes: 62 * GB, env: { LINT_THREADS: value } };
    expect(() => resolveLintThreads(input)).toThrow(LintThreadsError);
    expect(() => resolveLintThreads(input)).toThrow(/LINT_THREADS/u);
  });

  it("the memory a process may use is the smaller of the machine and its cgroup limit", () => {
    expect(usableMemoryBytes(62 * GB, undefined)).toBe(62 * GB);
    expect(usableMemoryBytes(62 * GB, 0)).toBe(62 * GB);
    expect(usableMemoryBytes(62 * GB, 2 ** 64)).toBe(62 * GB);
    expect(usableMemoryBytes(62 * GB, 12 * GB)).toBe(12 * GB);
  });
});

describe("the heap of every lint thread", () => {
  it("is 16384 MB when the caller sets nothing or less", () => {
    expect(lintHeapMb(undefined)).toBe(LINT_HEAP_MB);
    expect(lintHeapMb("")).toBe(LINT_HEAP_MB);
    expect(lintHeapMb("--max-old-space-size=4096")).toBe(LINT_HEAP_MB);
    expect(lintHeapMb("--max-old-space-size=16384")).toBe(16_384);
  });

  it("follows a larger heap of the caller, whichever option comes last or first", () => {
    expect(lintHeapMb("--max-old-space-size=24576")).toBe(24_576);
    expect(lintHeapMb("--max-old-space-size=24576 --max-old-space-size=4096")).toBe(24_576);
    expect(lintHeapMb("--trace-warnings --max-old-space-size=32768")).toBe(32_768);
  });

  it("accepts the underscore spelling that Node accepts, in any place of the name", () => {
    expect(lintHeapMb("--max_old_space_size=20000")).toBe(20_000);
    expect(lintHeapMb("--max-old_space-size=30000 --max_old_space_size=4096")).toBe(30_000);
  });

  it("the command is ESLint with zero warnings, the thread count and the heap", () => {
    expect(lintCommand("/usr/bin/node", 3, "--max-old-space-size=24576")).toEqual({
      program: "/usr/bin/node",
      args: [
        "--max-old-space-size=24576",
        "node_modules/eslint/bin/eslint.js",
        ".",
        "--max-warnings",
        "0",
        "--concurrency",
        "3",
      ],
    });
  });
});

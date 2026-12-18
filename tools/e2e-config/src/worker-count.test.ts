import { describe, expect, it } from "vitest";

import { E2eConfigError } from "./e2e-config-error.js";
import {
  DEFAULT_WORKER_COUNT,
  PROVEN_CORES,
  PROVEN_MEMORY_GB,
  PROVEN_WORKER_COUNT,
  defaultWorkerCount,
  parseWorkerCount,
  resolveWorkerCount,
} from "./worker-count.js";
import { describeWorkerMachine, usableMemoryBytes } from "./worker-machine.js";

const GB = 1024 ** 3;

/** The machine with 32 cores and 62.8 GiB that proved the count. */
const PROVEN_MACHINE = { availableParallelism: 32, memoryBytes: 67_426_017_280 };

describe("worker count", () => {
  it("an unset E2E_WORKERS gives the fallback", () => {
    expect(parseWorkerCount(undefined, DEFAULT_WORKER_COUNT)).toBe(2);
    expect(parseWorkerCount(undefined, 6)).toBe(6);
  });

  it("a whole number of at least 1 is taken as it is", () => {
    expect(parseWorkerCount("1", 2)).toBe(1);
    expect(parseWorkerCount("16", 2)).toBe(16);
  });

  it.each(["0", "-1", "abc", "2.5", "", " 2", "2 ", "1e1", "99999999999999999999"])(
    "rejects %j with a message that names the variable",
    (value) => {
      expect(() => parseWorkerCount(value, 2)).toThrow(E2eConfigError);
      expect(() => parseWorkerCount(value, 2)).toThrow(/E2E_WORKERS/u);
    },
  );
});

describe("default worker count from the machine", () => {
  it("the proven numbers are the ones of the measurement: 8 workers on 32 cores and 62 GiB", () => {
    expect(DEFAULT_WORKER_COUNT).toBe(2);
    expect(PROVEN_WORKER_COUNT).toBe(8);
    expect(PROVEN_CORES).toBe(32);
    expect(PROVEN_MEMORY_GB).toBe(62);
  });

  it("the proven machine gets the proven count", () => {
    expect(defaultWorkerCount(PROVEN_MACHINE)).toBe(8);
    expect(defaultWorkerCount({ availableParallelism: 32, memoryBytes: 62 * GB })).toBe(8);
  });

  it("a machine with more cores and memory than the proven one gets no more than the proven count", () => {
    expect(defaultWorkerCount({ availableParallelism: 128, memoryBytes: 512 * GB })).toBe(8);
  });

  it.each([
    // [cores, memory in GiB, workers]; 8 x cores / 32 and 8 x memory / 62 rounded down, the smaller.
    [32, 61.9, 7],
    [31, 62, 7],
    [29, 62, 7],
    [28, 62, 7],
    [27, 62, 6],
    [24, 62, 6],
    [23, 62, 5],
    [16, 62, 4],
    [15, 62, 3],
    [12, 62, 3],
    [11, 62, 2],
    [10, 62, 2],
    [32, 46.6, 6],
    [32, 31, 4],
    [32, 15.4, 2],
    [32, 8, 2],
    [4, 16, 2],
    [2, 8, 2],
    [1, 2, 2],
    [0, 0, 2],
  ])("%i cores and %f GiB give %i workers", (cores, memoryGb, expected) => {
    expect(defaultWorkerCount({ availableParallelism: cores, memoryBytes: memoryGb * GB })).toBe(
      expected,
    );
  });
});

describe("the worker count of a run", () => {
  it("an unset E2E_WORKERS gives the default of the machine", () => {
    expect(resolveWorkerCount({ env: {}, machine: PROVEN_MACHINE })).toBe(8);
    expect(
      resolveWorkerCount({
        env: {},
        machine: { availableParallelism: 8, memoryBytes: 16 * GB },
      }),
    ).toBe(2);
  });

  it("CI gets 2 workers on any machine", () => {
    expect(resolveWorkerCount({ env: { CI: "true" }, machine: PROVEN_MACHINE })).toBe(2);
    expect(resolveWorkerCount({ env: { CI: "1" }, machine: PROVEN_MACHINE })).toBe(2);
  });

  it("an empty CI is not CI", () => {
    expect(resolveWorkerCount({ env: { CI: "" }, machine: PROVEN_MACHINE })).toBe(8);
  });

  it("E2E_WORKERS overrides the default, in CI too, also above the proven count", () => {
    expect(resolveWorkerCount({ env: { E2E_WORKERS: "3" }, machine: PROVEN_MACHINE })).toBe(3);
    expect(resolveWorkerCount({ env: { E2E_WORKERS: "12" }, machine: PROVEN_MACHINE })).toBe(12);
    expect(
      resolveWorkerCount({ env: { E2E_WORKERS: "2", CI: "true" }, machine: PROVEN_MACHINE }),
    ).toBe(2);
    expect(
      resolveWorkerCount({ env: { E2E_WORKERS: "4", CI: "true" }, machine: PROVEN_MACHINE }),
    ).toBe(4);
  });

  it.each(["0", "abc", "", "2.5"])(
    "an invalid E2E_WORKERS %j fails at start, in CI too",
    (value) => {
      expect(() =>
        resolveWorkerCount({ env: { E2E_WORKERS: value }, machine: PROVEN_MACHINE }),
      ).toThrow(E2eConfigError);
      expect(() =>
        resolveWorkerCount({ env: { E2E_WORKERS: value, CI: "true" }, machine: PROVEN_MACHINE }),
      ).toThrow(/E2E_WORKERS/u);
    },
  );
});

describe("the machine of a run", () => {
  it("the memory a process may use is the smaller of the machine and its cgroup limit", () => {
    expect(usableMemoryBytes(62 * GB, undefined)).toBe(62 * GB);
    expect(usableMemoryBytes(62 * GB, 0)).toBe(62 * GB);
    expect(usableMemoryBytes(62 * GB, 2 ** 64)).toBe(62 * GB);
    expect(usableMemoryBytes(62 * GB, 12 * GB)).toBe(12 * GB);
  });

  it("describes the machine the tests run on with positive numbers", () => {
    const machine = describeWorkerMachine();
    expect(machine.availableParallelism).toBeGreaterThanOrEqual(1);
    expect(machine.memoryBytes).toBeGreaterThan(0);
    expect(defaultWorkerCount(machine)).toBeGreaterThanOrEqual(DEFAULT_WORKER_COUNT);
    expect(defaultWorkerCount(machine)).toBeLessThanOrEqual(PROVEN_WORKER_COUNT);
  });
});

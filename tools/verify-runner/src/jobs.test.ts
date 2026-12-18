import { describe, expect, it } from "vitest";

import { costOf, defaultJobBudget, parseJobBudget, VerifyJobsError } from "./jobs.js";

describe("job budget", () => {
  it.each([
    [1, 1],
    [2, 2],
    [16, 16],
    [0, 1],
    [7.9, 7],
  ])("the default for %s cores is %s units, never below 1", (cores, expected) => {
    expect(defaultJobBudget(cores)).toBe(expected);
  });

  it("an unset VERIFY_JOBS gives the default of the machine", () => {
    expect(parseJobBudget(undefined, 16)).toBe(16);
    expect(parseJobBudget(undefined, 1)).toBe(1);
  });

  it("VERIFY_JOBS overrides the default", () => {
    expect(parseJobBudget("3", 16)).toBe(3);
    expect(parseJobBudget("1", 16)).toBe(1);
    expect(parseJobBudget("64", 2)).toBe(64);
  });

  it.each(["0", "-1", "abc", "2.5", "", " 2"])("rejects VERIFY_JOBS=%j", (value) => {
    expect(() => parseJobBudget(value, 16)).toThrow(VerifyJobsError);
    expect(() => parseJobBudget(value, 16)).toThrow(/VERIFY_JOBS/u);
  });

  it("a single-threaded check costs 1 and a check with a worker pool half the budget", () => {
    expect(costOf("single", 16)).toBe(1);
    expect(costOf("pool", 16)).toBe(8);
    expect(costOf("pool", 5)).toBe(3);
    expect(costOf("pool", 2)).toBe(1);
  });

  it("a check never costs more than the whole budget", () => {
    expect(costOf("pool", 1)).toBe(1);
    expect(costOf("single", 1)).toBe(1);
  });

  it("a check started with a fixed number of threads costs that many units", () => {
    expect(costOf(8, 32)).toBe(8);
    expect(costOf(1, 32)).toBe(1);
    expect(costOf(8, 16)).toBe(8);
  });

  it("a fixed thread count never costs more than the whole budget or less than 1", () => {
    expect(costOf(8, 4)).toBe(4);
    expect(costOf(8, 1)).toBe(1);
    expect(costOf(0, 16)).toBe(1);
    expect(costOf(2.9, 16)).toBe(2);
  });
});

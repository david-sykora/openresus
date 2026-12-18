import { describe, expect, it } from "vitest";

import { formatBlock, formatDuration, formatSummary, passed } from "./report.js";

import type { CheckResult } from "./report.js";

const PASSING: CheckResult = { name: "lint", exitCode: 0, durationMs: 1500, output: "ok\nfine\n" };
const FAILING: CheckResult = {
  name: "typecheck",
  exitCode: 2,
  durationMs: 12_345,
  output: "error TS1\n",
};

describe("report", () => {
  it("formats a duration in seconds with one decimal", () => {
    expect(formatDuration(0)).toBe("0.0s");
    expect(formatDuration(12_345)).toBe("12.3s");
  });

  it("a check passes with exit code 0 only", () => {
    expect(passed(PASSING)).toBe(true);
    expect(passed(FAILING)).toBe(false);
  });

  it("prints the output of a check as one block with every line prefixed by its name", () => {
    expect(formatBlock(PASSING)).toBe("[lint] passed in 1.5s\n[lint] ok\n[lint] fine\n");
    expect(formatBlock(FAILING)).toBe(
      "[typecheck] FAILED (exit 2) in 12.3s\n[typecheck] error TS1\n",
    );
  });

  it("a check without output is a header only", () => {
    expect(formatBlock({ ...PASSING, output: "" })).toBe("[lint] passed in 1.5s\n");
  });

  it("the summary lists every check with pass or fail and its duration", () => {
    const summary = formatSummary([PASSING, FAILING], 20_000);
    expect(summary).toContain("PASS  lint       1.5s");
    expect(summary).toContain("FAIL  typecheck  12.3s");
    expect(summary).toContain("verify: 1 of 2 checks failed in 20.0s: typecheck.");
  });

  it("the summary says when everything passed", () => {
    expect(formatSummary([PASSING], 1500)).toContain("verify: all 1 checks passed in 1.5s.");
  });
});

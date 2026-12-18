import { describe, expect, it } from "vitest";

import { compareProblems, formatProblem } from "./problem.js";

import type { Problem } from "./problem.js";

describe("formatProblem", () => {
  it("formats a problem with a line as path:line: message", () => {
    expect(formatProblem({ path: "a/b.ts", line: 7, message: "bad" })).toBe("a/b.ts:7: bad");
  });

  it("formats a file-wide problem as path: message", () => {
    expect(formatProblem({ path: "list.json", line: undefined, message: "stale" })).toBe(
      "list.json: stale",
    );
  });
});

describe("compareProblems", () => {
  it("sorts by path, then line with file-wide problems first, then message", () => {
    const problems: readonly Problem[] = [
      { path: "b.ts", line: 1, message: "a" },
      { path: "a.ts", line: 9, message: "a" },
      { path: "a.ts", line: 2, message: "b" },
      { path: "a.ts", line: 2, message: "a" },
      { path: "a.ts", line: undefined, message: "z" },
      { path: "a.ts", line: 2, message: "a" },
    ];
    expect([...problems].sort(compareProblems).map(formatProblem)).toEqual([
      "a.ts: z",
      "a.ts:2: a",
      "a.ts:2: a",
      "a.ts:2: b",
      "a.ts:9: a",
      "b.ts:1: a",
    ]);
  });
});

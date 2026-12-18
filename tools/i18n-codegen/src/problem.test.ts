import { describe, expect, it } from "vitest";

import { compareProblems, formatProblem } from "./problem.js";

describe("formatProblem", () => {
  it("formats a problem as path and message", () => {
    expect(formatProblem({ path: "a/b.json", message: "broken" })).toBe("a/b.json: broken");
  });
});

describe("compareProblems", () => {
  it("orders by path first and by message second", () => {
    const sorted = [
      { path: "b", message: "a" },
      { path: "a", message: "z" },
      { path: "a", message: "b" },
      { path: "a", message: "b" },
    ].sort(compareProblems);
    expect(sorted.map((problem) => `${problem.path}:${problem.message}`)).toEqual([
      "a:b",
      "a:b",
      "a:z",
      "b:a",
    ]);
  });
});

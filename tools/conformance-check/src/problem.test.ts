import { describe, expect, it } from "vitest";

import { compareProblems, createProblem, formatProblem } from "./problem.js";

describe("formatProblem", () => {
  it("formats as path:line: message", () => {
    expect(formatProblem(createProblem("docs/a.md", 12, "broken"))).toBe("docs/a.md:12: broken");
  });
});

describe("compareProblems", () => {
  it("orders by path, then line, then message", () => {
    const sorted = [
      createProblem("b.md", 1, "x"),
      createProblem("a.md", 5, "x"),
      createProblem("a.md", 2, "y"),
      createProblem("a.md", 2, "x"),
    ].sort(compareProblems);
    expect(sorted.map(formatProblem)).toEqual(["a.md:2: x", "a.md:2: y", "a.md:5: x", "b.md:1: x"]);
  });

  it("treats identical problems as equal", () => {
    expect(compareProblems(createProblem("a.md", 1, "x"), createProblem("a.md", 1, "x"))).toBe(0);
  });
});

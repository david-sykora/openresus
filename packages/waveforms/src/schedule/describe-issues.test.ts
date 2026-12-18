import { describe, expect, it } from "vitest";
import { z } from "zod";

import { describeIssues } from "./describe-issues.js";

describe("describeIssues", () => {
  it("names the path of each problem", () => {
    const result = z.strictObject({ a: z.number(), b: z.string() }).safeParse({ a: "x", b: 1 });

    expect(result.success).toBe(false);
    expect(result.error === undefined ? "" : describeIssues(result.error.issues)).toMatch(
      /^a: .*; b: /u,
    );
  });

  it("gives the bare message for a problem without a path", () => {
    const result = z.number().safeParse("x");

    expect(result.error === undefined ? "" : describeIssues(result.error.issues)).toMatch(
      /number/u,
    );
  });
});

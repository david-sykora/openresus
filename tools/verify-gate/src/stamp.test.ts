import { describe, expect, it } from "vitest";

import { createStamp, stampText, TREE_A, TREE_B } from "./fakes.test-support.js";
import { evaluateStamp, isObjectId, serializeStamp, STAMP_VERSION } from "./stamp.js";

import type { StampProblem, StampVerdict } from "./stamp.js";

function expectInvalid(verdict: StampVerdict, problem: StampProblem, detailPart: string): void {
  expect(verdict.kind).toBe("invalid");
  if (verdict.kind === "invalid") {
    expect(verdict.problem).toBe(problem);
    expect(verdict.detail).toContain(detailPart);
  }
}

describe("stamp format", () => {
  it("round-trips a stamp through serialize and evaluate", () => {
    const stamp = createStamp(TREE_A);
    const verdict = evaluateStamp(serializeStamp(stamp), TREE_A);
    expect(verdict).toEqual({ kind: "valid", stamp });
  });

  it("refuses to serialize a stamp that does not match the schema", () => {
    expect(() => serializeStamp(createStamp("not-a-hash"))).toThrow();
    expect(() => serializeStamp(createStamp(TREE_A, { startedAt: "yesterday" }))).toThrow();
  });

  it("accepts SHA-1 and SHA-256 object ids only", () => {
    expect(isObjectId("a".repeat(40))).toBe(true);
    expect(isObjectId("a".repeat(64))).toBe(true);
    expect(isObjectId("a".repeat(41))).toBe(false);
    expect(isObjectId("../etc")).toBe(false);
  });
});

describe("stamp evaluation", () => {
  it("reports text that is not JSON as unreadable", () => {
    const verdict = evaluateStamp("{oops", TREE_A);
    expect(verdict).toMatchObject({ kind: "invalid", problem: "unreadable-stamp" });
  });

  it("reports JSON that is not an object as unreadable", () => {
    expect(evaluateStamp("null", TREE_A)).toMatchObject({ problem: "unreadable-stamp" });
  });

  it("reports a stamp of another format version as old format", () => {
    const text = JSON.stringify({ ...createStamp(TREE_A), version: STAMP_VERSION - 1 });
    expect(evaluateStamp(text, TREE_A)).toMatchObject({ problem: "old-format" });
    expect(evaluateStamp('{"treeHash":"x"}', TREE_A)).toMatchObject({
      problem: "unreadable-stamp",
    });
  });

  it("reports a stamp that misses fields as unreadable", () => {
    const text = JSON.stringify({ version: STAMP_VERSION, treeHash: TREE_A });
    expect(evaluateStamp(text, TREE_A)).toMatchObject({ problem: "unreadable-stamp" });
  });

  it("reports a stamp that records another tree as unreadable", () => {
    expectInvalid(evaluateStamp(stampText(TREE_B), TREE_A), "unreadable-stamp", TREE_B);
  });

  it("reports a failed command", () => {
    const base = createStamp(TREE_A);
    const failed = {
      ...base,
      commands: base.commands.map((c) => ({ ...c, exitCode: c.name === "e2e" ? 1 : 0 })),
    };
    expectInvalid(evaluateStamp(JSON.stringify(failed), TREE_A), "failed-command", "e2e");
  });

  it("reports a missing command as failed", () => {
    const base = createStamp(TREE_A);
    const partial = { ...base, commands: base.commands.slice(0, 2) };
    expectInvalid(evaluateStamp(JSON.stringify(partial), TREE_A), "failed-command", "e2e:visual");
  });
});

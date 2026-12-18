import { describe, expect, it } from "vitest";

import { parseAllowlist } from "./allowlist.js";
import { LintDisableCheckError } from "./errors.js";

const PATH = "tools/list.json";

function json(value: unknown): string {
  return JSON.stringify(value);
}

function failureOf(text: string): string {
  try {
    parseAllowlist(PATH, text);
  } catch (error: unknown) {
    // The test only needs the message; other error types must fail the test.
    if (error instanceof LintDisableCheckError) {
      return error.message;
    }
    throw error;
  }
  throw new Error("expected parseAllowlist to throw");
}

describe("parseAllowlist", () => {
  it("reads entries and defaults count to 1", () => {
    const entries = parseAllowlist(
      PATH,
      json({
        $comment: "why",
        entries: [
          { file: "a.ts", rule: "r1", reason: "because" },
          { file: "b.ts", rule: "r2", reason: "because", count: 3 },
        ],
      }),
    );
    expect(entries).toEqual([
      { file: "a.ts", rule: "r1", reason: "because", count: 1 },
      { file: "b.ts", rule: "r2", reason: "because", count: 3 },
    ]);
  });

  it("accepts an empty entry list", () => {
    expect(parseAllowlist(PATH, json({ $comment: "none", entries: [] }))).toEqual([]);
  });

  it("rejects text that is not JSON, naming the file", () => {
    expect(failureOf("{ nope")).toMatch(/^tools\/list\.json is not valid JSON: /);
    expect(failureOf("")).toMatch(/is not valid JSON/);
  });

  it("rejects a missing $comment or entries property", () => {
    expect(failureOf(json({ entries: [] }))).toMatch(/\$comment/);
    expect(failureOf(json({ $comment: "x" }))).toMatch(/entries/);
  });

  it("rejects JSON that is not an object", () => {
    expect(failureOf("[]")).toMatch(/does not match the allowlist schema/);
    expect(failureOf("null")).toMatch(/does not match the allowlist schema/);
  });

  it("rejects entries with missing, empty or mistyped fields", () => {
    const base = { file: "a.ts", rule: "r", reason: "why" };
    for (const [field, value] of [
      ["file", undefined],
      ["file", ""],
      ["rule", undefined],
      ["rule", ""],
      ["reason", undefined],
      ["reason", ""],
      ["reason", 5],
    ] as const) {
      const entry = { ...base, [field]: value };
      expect(failureOf(json({ $comment: "x", entries: [entry] }))).toContain(`entries.0.${field}`);
    }
  });

  it("rejects a count that is not a positive integer", () => {
    for (const count of [0, -1, 1.5, "2"]) {
      const entry = { file: "a.ts", rule: "r", reason: "why", count };
      expect(failureOf(json({ $comment: "x", entries: [entry] }))).toContain("entries.0.count");
    }
  });

  it("rejects unknown properties on the file and on entries", () => {
    expect(failureOf(json({ $comment: "x", entries: [], extra: 1 }))).toMatch(/extra/);
    const entry = { file: "a.ts", rule: "r", reason: "why", note: "x" };
    expect(failureOf(json({ $comment: "x", entries: [entry] }))).toMatch(/note/);
  });

  it("rejects two entries for the same file and rule", () => {
    const entry = { file: "a.ts", rule: "r", reason: "why" };
    expect(failureOf(json({ $comment: "x", entries: [entry, entry] }))).toBe(
      `${PATH} has two entries for a.ts and r; merge them and use count`,
    );
  });
});

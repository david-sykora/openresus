import { describe, expect, it } from "vitest";

import { matchAllowlist } from "./match.js";
import { formatProblem } from "./problem.js";

import type { AllowlistEntry } from "./allowlist.js";
import type { Suppression } from "./scan.js";

const LIST = "tools/list.json";

function found(file: string, rule: string, line: number): Suppression {
  return { file, line, tool: "eslint", rule, reason: "why" };
}

function entry(file: string, rule: string, count = 1): AllowlistEntry {
  return { file, rule, reason: "approved", count };
}

function messages(
  suppressions: readonly Suppression[],
  entries: readonly AllowlistEntry[],
): readonly string[] {
  return matchAllowlist(suppressions, entries, LIST).map(formatProblem);
}

describe("matchAllowlist", () => {
  it("accepts a suppression that has an entry for its file and rule", () => {
    expect(messages([found("a.ts", "r", 3)], [entry("a.ts", "r")])).toEqual([]);
  });

  it("reports a suppression without an entry, once per occurrence", () => {
    expect(messages([found("a.ts", "r", 3), found("a.ts", "r", 9)], [])).toEqual([
      "a.ts:3: eslint-disable-next-line r is not in the allowlist (tools/list.json)",
      "a.ts:9: eslint-disable-next-line r is not in the allowlist (tools/list.json)",
    ]);
  });

  it("treats the same rule in another file as unlisted", () => {
    expect(messages([found("b.ts", "r", 1)], [entry("a.ts", "r")])).toEqual([
      "b.ts:1: eslint-disable-next-line r is not in the allowlist (tools/list.json)",
      "tools/list.json: stale entry for a.ts and r: no matching suppression comment found",
    ]);
  });

  it("treats another rule in the same file as unlisted", () => {
    expect(messages([found("a.ts", "other", 1)], [entry("a.ts", "r")])).toEqual([
      "a.ts:1: eslint-disable-next-line other is not in the allowlist (tools/list.json)",
      "tools/list.json: stale entry for a.ts and r: no matching suppression comment found",
    ]);
  });

  it("accepts as many occurrences as the entry count", () => {
    const suppressions = [found("a.ts", "r", 1), found("a.ts", "r", 5), found("a.ts", "r", 8)];
    expect(messages(suppressions, [entry("a.ts", "r", 3)])).toEqual([]);
  });

  it("reports the occurrences above the count, in line order", () => {
    const suppressions = [found("a.ts", "r", 8), found("a.ts", "r", 1), found("a.ts", "r", 5)];
    expect(messages(suppressions, [entry("a.ts", "r", 1)])).toEqual([
      "a.ts:5: occurrence 2 of eslint-disable-next-line r exceeds the allowlist count of 1 (tools/list.json)",
      "a.ts:8: occurrence 3 of eslint-disable-next-line r exceeds the allowlist count of 1 (tools/list.json)",
    ]);
  });

  it("reports an entry without any matching comment as stale", () => {
    expect(messages([], [entry("a.ts", "r"), entry("b.ts", "s", 2)])).toEqual([
      "tools/list.json: stale entry for a.ts and r: no matching suppression comment found",
      "tools/list.json: stale entry for b.ts and s: no matching suppression comment found",
    ]);
  });

  it("reports an entry whose count is higher than the number of comments as stale", () => {
    expect(messages([found("a.ts", "r", 1)], [entry("a.ts", "r", 4)])).toEqual([
      "tools/list.json: stale entry for a.ts and r: count is 4 but only 1 matching suppression comment(s) found",
    ]);
  });

  it("reports a count that is one too high, and accepts a count that matches exactly", () => {
    const suppressions = [found("a.ts", "r", 1), found("a.ts", "r", 2)];
    expect(messages(suppressions, [entry("a.ts", "r", 3)])).toEqual([
      "tools/list.json: stale entry for a.ts and r: count is 3 but only 2 matching suppression comment(s) found",
    ]);
    expect(messages(suppressions, [entry("a.ts", "r", 2)])).toEqual([]);
  });

  it("passes an empty repository with an empty allowlist", () => {
    expect(messages([], [])).toEqual([]);
  });
});

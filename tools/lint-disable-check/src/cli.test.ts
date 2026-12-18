import { describe, expect, it } from "vitest";

import { ALLOWLIST_PATH, runCli } from "./cli.js";

import type { SystemAccess } from "./system.js";

function allowlist(...entries: readonly Record<string, unknown>[]): string {
  return JSON.stringify({ $comment: "test", entries });
}

function fakeSystem(files: ReadonlyMap<string, string>, listed?: readonly string[]): SystemAccess {
  return {
    listFiles: (): readonly string[] => listed ?? [...files.keys()],
    readTextFile: (path: string): string | undefined => files.get(path),
  };
}

interface RunResult {
  readonly code: number;
  readonly output: readonly string[];
}

function run(system: SystemAccess, args: readonly string[] = []): RunResult {
  const output: string[] = [];
  const code = runCli({
    args,
    system,
    writeOut: (line: string): void => {
      output.push(line);
    },
  });
  return { code, output };
}

const APPROVED = "// eslint-disable-next-line security/detect-x -- approved\nconst a = 1;";

const GOOD_FILES = new Map([
  [
    ALLOWLIST_PATH,
    allowlist({ file: "src/a.ts", rule: "security/detect-x", reason: "approved by review" }),
  ],
  ["src/a.ts", APPROVED],
  ["src/b.ts", "export const b = 1;"],
  ["src/c.css", "a { color: red; }"],
  ["README.md", "// eslint-disable-next-line markdown is not scanned"],
]);

describe("runCli", () => {
  it("exits 0 and prints a summary when every suppression is approved", () => {
    expect(run(fakeSystem(GOOD_FILES))).toEqual({
      code: 0,
      output: ["lint-disable-check: clean (3 file(s), 1 suppression(s))"],
    });
  });

  it("scans only files with the supported extensions", () => {
    const files = new Map(GOOD_FILES);
    files.set("docs/x.md", "/* eslint-disable */");
    files.set("data.json", "/* eslint-disable */");
    expect(run(fakeSystem(files)).code).toBe(0);
  });

  it("exits 1 and prints one path:line: message line per problem, then a summary", () => {
    const files = new Map(GOOD_FILES);
    files.set("src/b.ts", "export const b = 1;\n/* eslint-disable */");
    files.set("src/c.css", "a {}\n\n/* stylelint-disable-line x -- y */");
    expect(run(fakeSystem(files))).toEqual({
      code: 1,
      output: [
        "src/b.ts:2: eslint-disable is not allowed; use // eslint-disable-next-line <rule> -- <reason>",
        "src/c.css:3: stylelint-disable-line is not allowed; use /* stylelint-disable-next-line <rule> -- <reason> */",
        "lint-disable-check: 2 problem(s)",
      ],
    });
  });

  it("exits 1 for a suppression that is not in the allowlist", () => {
    const files = new Map(GOOD_FILES);
    files.set("src/b.ts", "// eslint-disable-next-line other-rule -- sneaky\nexport const b = 1;");
    const result = run(fakeSystem(files));
    expect(result.code).toBe(1);
    expect(result.output[0]).toBe(
      `src/b.ts:1: eslint-disable-next-line other-rule is not in the allowlist (${ALLOWLIST_PATH})`,
    );
  });

  it("exits 1 when occurrences exceed the entry count", () => {
    const files = new Map(GOOD_FILES);
    files.set("src/a.ts", `${APPROVED}\n${APPROVED}`);
    const result = run(fakeSystem(files));
    expect(result.code).toBe(1);
    expect(result.output[0]).toMatch(/^src\/a\.ts:3: occurrence 2 of .* count of 1/);
  });

  it("accepts several occurrences when the entry has a larger count", () => {
    const files = new Map(GOOD_FILES);
    files.set("src/a.ts", `${APPROVED}\n${APPROVED}`);
    files.set(
      ALLOWLIST_PATH,
      allowlist({ file: "src/a.ts", rule: "security/detect-x", reason: "twice", count: 2 }),
    );
    expect(run(fakeSystem(files)).output).toEqual([
      "lint-disable-check: clean (3 file(s), 2 suppression(s))",
    ]);
  });

  it("exits 1 for an allowlist entry whose count is higher than the comments found", () => {
    const files = new Map(GOOD_FILES);
    files.set(
      ALLOWLIST_PATH,
      allowlist({ file: "src/a.ts", rule: "security/detect-x", reason: "slack", count: 2 }),
    );
    expect(run(fakeSystem(files))).toEqual({
      code: 1,
      output: [
        `${ALLOWLIST_PATH}: stale entry for src/a.ts and security/detect-x: count is 2 but only 1 matching suppression comment(s) found`,
        "lint-disable-check: 1 problem(s)",
      ],
    });
  });

  it("checks every file the injected listing returns, tracked or not", () => {
    const files = new Map(GOOD_FILES);
    files.set("src/new-untracked.ts", "/* eslint-disable */");
    const result = run(fakeSystem(files));
    expect(result.code).toBe(1);
    expect(result.output[0]).toMatch(/^src\/new-untracked\.ts:1: eslint-disable is not allowed/);
  });

  it("exits 1 for an allowlist entry without a matching comment", () => {
    const files = new Map(GOOD_FILES);
    files.set("src/a.ts", "export const a = 1;");
    const result = run(fakeSystem(files));
    expect(result.code).toBe(1);
    expect(result.output[0]).toBe(
      `${ALLOWLIST_PATH}: stale entry for src/a.ts and security/detect-x: no matching suppression comment found`,
    );
  });

  it("ignores suppression text inside string literals of test files", () => {
    const files = new Map(GOOD_FILES);
    files.set("src/a.test.ts", 'const fixture = "/* eslint-disable */";');
    expect(run(fakeSystem(files)).code).toBe(0);
  });

  it("exits 2 with a clear message for invalid JSON", () => {
    const files = new Map(GOOD_FILES);
    files.set(ALLOWLIST_PATH, "{ not json");
    const result = run(fakeSystem(files));
    expect(result.code).toBe(2);
    expect(result.output).toHaveLength(1);
    expect(
      result.output[0]?.startsWith(`lint-disable-check: ${ALLOWLIST_PATH} is not valid JSON: `),
    ).toBe(true);
  });

  it("exits 2 with a clear message for a schema violation", () => {
    const files = new Map(GOOD_FILES);
    files.set(ALLOWLIST_PATH, allowlist({ file: "src/a.ts", rule: "r" }));
    const result = run(fakeSystem(files));
    expect(result.code).toBe(2);
    expect(result.output).toEqual([
      expect.stringContaining(
        `lint-disable-check: ${ALLOWLIST_PATH} does not match the allowlist schema: entries.0.reason`,
      ),
    ]);
  });

  it("exits 2 when the allowlist file is missing", () => {
    const files = new Map(GOOD_FILES);
    files.delete(ALLOWLIST_PATH);
    expect(run(fakeSystem(files, ["src/a.ts"]))).toEqual({
      code: 2,
      output: [`lint-disable-check: cannot read ${ALLOWLIST_PATH}`],
    });
  });

  it("exits 2 when a listed file cannot be read", () => {
    expect(run(fakeSystem(GOOD_FILES, ["src/a.ts", "src/gone.ts"]))).toEqual({
      code: 2,
      output: ["lint-disable-check: cannot read src/gone.ts"],
    });
  });

  it("exits 2 with a usage message when arguments are given", () => {
    expect(run(fakeSystem(GOOD_FILES), ["extra"])).toEqual({
      code: 2,
      output: ["lint-disable-check: Usage: lint-disable-check (takes no arguments)"],
    });
  });

  it("rethrows unexpected errors instead of hiding them", () => {
    const broken: SystemAccess = {
      listFiles: (): readonly string[] => {
        throw new TypeError("boom");
      },
      readTextFile: (): string | undefined => GOOD_FILES.get(ALLOWLIST_PATH),
    };
    expect(() => run(broken)).toThrow("boom");
  });
});

describe("runCli: inline configuration and coverage pragmas", () => {
  function withSource(text: string, ...entries: readonly Record<string, unknown>[]): RunResult {
    const files = new Map<string, string>([
      [ALLOWLIST_PATH, allowlist(...entries)],
      ["src/a.ts", text],
    ]);
    return run(fakeSystem(files));
  }

  it("fails on an inline ESLint configuration comment that is not allow-listed", () => {
    for (const comment of [
      '/* eslint no-console: "off" */',
      "/* eslint-env node */",
      "/* global window */",
    ]) {
      const result = withSource(`${comment}\nexport const a = 1;`);
      expect(result.code).toBe(1);
      expect(result.output[0]).toMatch(/^src\/a\.ts:1/);
      expect(result.output[0]).toContain("is not in the allowlist");
    }
  });

  it("fails on a coverage pragma that is not allow-listed", () => {
    for (const [comment, name] of [
      ["/* v8 ignore next */", "v8 ignore"],
      ["// istanbul ignore next", "istanbul ignore"],
      ["/* c8 ignore start */", "c8 ignore"],
    ] as const) {
      const result = withSource(`export const a = 1;\n${comment}\nexport const b = 2;`);
      expect(result.code).toBe(1);
      expect(result.output[0]).toContain(`src/a.ts:2`);
      expect(result.output[0]).toContain(`${name} comment is not in the allowlist`);
    }
  });

  it("passes a pragma that has an allowlist entry and fails the one above its count", () => {
    const entry = { file: "src/a.ts", rule: "v8 ignore", reason: "reviewed: unreachable guard" };
    expect(withSource("/* v8 ignore next */\nexport const a = 1;", entry).code).toBe(0);
    const twice = withSource("/* v8 ignore next */\n// v8 ignore next\nexport const a = 1;", entry);
    expect(twice.code).toBe(1);
    expect(twice.output[0]).toContain("occurrence 2 of v8 ignore comment exceeds");
  });

  it("reports an allowlist entry for a pragma that is gone as stale", () => {
    const result = withSource("export const a = 1;", {
      file: "src/a.ts",
      rule: "istanbul ignore",
      reason: "was reviewed",
    });
    expect(result.code).toBe(1);
    expect(result.output[0]).toContain("stale entry for src/a.ts and istanbul ignore");
  });

  it("does not mistake a string or a line-comment global for a pragma", () => {
    const text = 'export const a = "/* v8 ignore next */";\n// global window\n';
    expect(withSource(text).code).toBe(0);
  });
});

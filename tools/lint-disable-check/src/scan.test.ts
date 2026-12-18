import { describe, expect, it } from "vitest";

import { isScannedPath, scanFile } from "./scan.js";

describe("isScannedPath", () => {
  it("accepts .ts .tsx .js .mjs .cjs and .css files, generated files included", () => {
    for (const path of [
      "a.ts",
      "dir/a.test.ts",
      "a.tsx",
      "a.js",
      "a.mjs",
      "a.cjs",
      "a.css",
      "a.module.css",
      "packages/x/src/layout.generated.ts",
      "types.d.ts",
    ]) {
      expect(isScannedPath(path)).toBe(true);
    }
  });

  it("rejects other extensions", () => {
    for (const path of ["a.json", "a.md", "a.html", "a.mts", "a.cts", "a.scss", "ts", "a.ts.bak"]) {
      expect(isScannedPath(path)).toBe(false);
    }
  });
});

describe("scanFile", () => {
  it("returns allowed suppressions of a script with file, line, rule and reason", () => {
    const text = [
      "const a = 1;",
      "// eslint-disable-next-line security/detect-x -- reviewed",
      "const b = a;",
    ].join("\n");
    expect(scanFile("src/a.ts", text)).toEqual({
      suppressions: [
        {
          file: "src/a.ts",
          line: 2,
          tool: "eslint",
          rule: "security/detect-x",
          reason: "reviewed",
        },
      ],
      problems: [],
    });
  });

  it("returns allowed stylelint suppressions of a css file", () => {
    const text = "a {\n  /* stylelint-disable-next-line declaration-no-important -- vendor */\n}";
    expect(scanFile("src/a.css", text)).toEqual({
      suppressions: [
        {
          file: "src/a.css",
          line: 2,
          tool: "stylelint",
          rule: "declaration-no-important",
          reason: "vendor",
        },
      ],
      problems: [],
    });
  });

  it("reports every rejected comment as a problem with file and line", () => {
    const text = [
      "/* eslint-disable */",
      "const a = 1; // eslint-disable-line some-rule -- why",
      "// eslint-disable-next-line a, b -- why",
      "// eslint-disable-next-line a",
      "/* eslint-enable */",
    ].join("\n");
    const result = scanFile("src/a.ts", text);
    expect(result.suppressions).toEqual([]);
    expect(result.problems.map((problem) => [problem.path, problem.line])).toEqual([
      ["src/a.ts", 1],
      ["src/a.ts", 2],
      ["src/a.ts", 3],
      ["src/a.ts", 4],
      ["src/a.ts", 5],
    ]);
  });

  it("reports rejected comments in css files", () => {
    const result = scanFile("a.css", "/* stylelint-disable */\na {}");
    expect(result.problems).toEqual([
      {
        path: "a.css",
        line: 1,
        message:
          "stylelint-disable is not allowed; use /* stylelint-disable-next-line <rule> -- <reason> */",
      },
    ]);
  });

  it("ignores suppression text that is inside string literals", () => {
    const text =
      'const fixture = "// eslint-disable-next-line x -- y";\nconst t = `/* eslint-disable */`;';
    expect(scanFile("a.test.ts", text)).toEqual({ suppressions: [], problems: [] });
  });

  it("scans generated files for suppressions too", () => {
    const result = scanFile("a.generated.ts", "/* eslint-disable */\nexport const a = 1;");
    expect(result.problems).toHaveLength(1);
  });

  it("returns nothing for a file without comments", () => {
    expect(scanFile("a.ts", "export const a = 1;")).toEqual({ suppressions: [], problems: [] });
  });

  it("treats a stylesheet comment that starts like a pragma as an ordinary comment", () => {
    const text =
      "/* global reset of the margins */\n/* eslint is not read here */\na { color: red; }";
    expect(scanFile("src/a.css", text)).toEqual({ suppressions: [], problems: [] });
  });

  it("returns an inline configuration comment of a script as a suppression to allow-list", () => {
    expect(scanFile("src/a.ts", "/* global window */\nexport const a = 1;")).toEqual({
      suppressions: [
        {
          file: "src/a.ts",
          line: 1,
          tool: "inline-config",
          rule: "global",
          reason: "global window",
        },
      ],
      problems: [],
    });
  });
});

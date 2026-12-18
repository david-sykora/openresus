import { describe, expect, it } from "vitest";

import { checkListedTests, isTestFilePath } from "./test-files.js";

import type { MatrixRow } from "./matrix-parser.js";

const MATRIX = "docs/devices/x/conformance.md";

function row(tests: readonly string[], id = "L15-AED-001"): MatrixRow {
  return { id, line: 7, tests, status: "done", reason: undefined };
}

function reader(files: ReadonlyMap<string, string>): (path: string) => string | undefined {
  return (path: string): string | undefined => files.get(path);
}

describe("isTestFilePath", () => {
  it("accepts unit, component and e2e test paths", () => {
    expect(isTestFilePath("devices/monitor-l15/src/a.test.ts")).toBe(true);
    expect(isTestFilePath("apps/web/src/A.test.tsx")).toBe(true);
    expect(isTestFilePath("e2e/journeys/power.spec.ts")).toBe(true);
    expect(isTestFilePath("e2e/power.spec.ts")).toBe(true);
  });

  it("rejects other paths", () => {
    expect(isTestFilePath("src/a.ts")).toBe(false);
    expect(isTestFilePath("src/a.spec.ts")).toBe(false);
    expect(isTestFilePath("other/journeys/power.spec.ts")).toBe(false);
    expect(isTestFilePath("src/a.test.js")).toBe(false);
  });
});

describe("checkListedTests", () => {
  it("passes when every listed file exists and mentions the ID", () => {
    const read = reader(
      new Map([
        ["a/x.test.ts", "// covers L15-AED-001"],
        ["e2e/y.spec.ts", "L15-AED-001"],
      ]),
    );
    expect(checkListedTests(MATRIX, [row(["a/x.test.ts", "e2e/y.spec.ts"])], read)).toEqual([]);
  });

  it("passes for rows without tests", () => {
    expect(checkListedTests(MATRIX, [row([])], reader(new Map()))).toEqual([]);
  });

  it("reports a listed file that does not exist", () => {
    expect(checkListedTests(MATRIX, [row(["a/missing.test.ts"])], reader(new Map()))).toEqual([
      {
        path: MATRIX,
        line: 7,
        message: "L15-AED-001: test file a/missing.test.ts does not exist",
      },
    ]);
  });

  it("reports a listed file that does not mention the ID", () => {
    const read = reader(new Map([["a/x.test.ts", "// covers L15-AED-0010"]]));
    expect(checkListedTests(MATRIX, [row(["a/x.test.ts"])], read)).toEqual([
      {
        path: MATRIX,
        line: 7,
        message: "L15-AED-001: test file a/x.test.ts does not mention L15-AED-001",
      },
    ]);
  });

  it("reports paths that are not repository-relative test files", () => {
    const paths = [
      "src/a.ts",
      "/etc/a.test.ts",
      "../a.test.ts",
      "a/../b.test.ts",
      "a\\b.test.ts",
      "",
    ];
    const read = reader(new Map());
    for (const path of paths) {
      expect(checkListedTests(MATRIX, [row([path])], read)).toEqual([
        {
          path: MATRIX,
          line: 7,
          message: `L15-AED-001: "${path}" is not a repository-relative test file path (*.test.ts, *.test.tsx or e2e/**/*.spec.ts)`,
        },
      ]);
    }
  });
});

describe("checkListedTests: skipped and todo tests", () => {
  const ID = "L15-AED-001";
  const SKIPPED = `it.skip("${ID} skipped", () => {});`;
  const TODO = `it.todo("${ID} todo");`;
  const RUNNING = `it("${ID} runs", () => {});`;

  it("does not count a file whose only mention is a skipped test", () => {
    const result = checkListedTests(
      MATRIX,
      [row(["a/x.test.ts"])],
      reader(new Map([["a/x.test.ts", SKIPPED]])),
    );
    expect(result).toEqual([
      {
        path: MATRIX,
        line: 7,
        message: `${ID}: test file a/x.test.ts mentions ${ID} only in skipped or todo tests, which do not test it`,
      },
    ]);
  });

  it("does not count a file whose only mention is a todo test", () => {
    const result = checkListedTests(
      MATRIX,
      [row(["a/x.test.ts"])],
      reader(new Map([["a/x.test.ts", TODO]])),
    );
    expect(result).toHaveLength(1);
    expect(result[0]?.message).toContain("only in skipped or todo tests");
  });

  it("does not count a test of a skipped suite", () => {
    const text = `describe.skip("suite", () => {\n  ${RUNNING}\n});`;
    const result = checkListedTests(
      MATRIX,
      [row(["a/x.test.ts"])],
      reader(new Map([["a/x.test.ts", text]])),
    );
    expect(result).toHaveLength(1);
  });

  it("counts the file when a running test mentions the ID next to a skipped one", () => {
    const text = `${SKIPPED}\n${RUNNING}`;
    expect(
      checkListedTests(MATRIX, [row(["a/x.test.ts"])], reader(new Map([["a/x.test.ts", text]]))),
    ).toEqual([]);
  });

  it("still reports a file that does not mention the ID at all with the old message", () => {
    const result = checkListedTests(
      MATRIX,
      [row(["a/x.test.ts"])],
      reader(new Map([["a/x.test.ts", "nothing"]])),
    );
    expect(result[0]?.message).toContain("does not mention");
  });
});

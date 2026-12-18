import { describe, expect, it } from "vitest";

import { checkDevice } from "./device-check.js";

const MATRIX_PATH = "docs/devices/x/conformance.md";

function matrixText(...rows: readonly string[]): string {
  return ["| Requirement | Spec | Tests | Status |", "| --- | --- | --- | --- |", ...rows].join(
    "\n",
  );
}

function read(files: ReadonlyMap<string, string>): (path: string) => string | undefined {
  return (path: string): string | undefined => files.get(path);
}

describe("checkDevice", () => {
  it("passes a consistent device and returns its definitions", () => {
    const result = checkDevice({
      matrix: {
        path: MATRIX_PATH,
        text: matrixText("| L15-AED-001 | [a.md](a.md) | a.test.ts | done |"),
      },
      specFiles: [{ path: "docs/devices/x/a.md", text: "| L15-AED-001 | Rule |" }],
      readTextFile: read(new Map([["a.test.ts", "L15-AED-001"]])),
    });
    expect(result.problems).toEqual([]);
    expect(result.definitions.map((definition) => definition.id)).toEqual(["L15-AED-001"]);
  });

  it("combines parse, matrix and listed test problems", () => {
    const result = checkDevice({
      matrix: {
        path: MATRIX_PATH,
        text: matrixText(
          "| L15-AED-001 | [a.md](a.md) | missing.test.ts | done |",
          "| L15-AED-002 | too few columns |",
        ),
      },
      specFiles: [
        { path: "docs/devices/x/a.md", text: "| L15-AED-001 | Rule |\n| L15-AED-003 | Rule |" },
      ],
      readTextFile: read(new Map()),
    });
    expect(result.problems.map((problem) => problem.message)).toEqual([
      "L15-AED-002: row has 2 columns, expected 4 (Requirement, Spec, Tests, Status)",
      "L15-AED-003: defined here but missing from the matrix (docs/devices/x/conformance.md)",
      "L15-AED-001: test file missing.test.ts does not exist",
    ]);
  });
});

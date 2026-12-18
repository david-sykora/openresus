import { describe, expect, it } from "vitest";

import { checkMatrix } from "./matrix-check.js";
import { compareProblems } from "./problem.js";

import type { MatrixRow } from "./matrix-parser.js";
import type { DefinedRequirement } from "./spec-parser.js";

const MATRIX = "docs/devices/x/conformance.md";
const SPEC = "docs/devices/x/a.md";

function definition(
  id: string,
  line: number,
  retired = false,
  kind: DefinedRequirement["kind"] = "primary",
): DefinedRequirement {
  return { id, path: SPEC, line, kind, retired };
}

function row(id: string, overrides: Partial<MatrixRow> = {}): MatrixRow {
  return {
    id,
    line: 10,
    tests: [],
    status: "todo",
    reason: undefined,
    ...overrides,
  };
}

function messages(
  definitions: readonly DefinedRequirement[],
  rows: readonly MatrixRow[],
): readonly string[] {
  return [...checkMatrix({ matrixPath: MATRIX, definitions, rows })]
    .sort(compareProblems)
    .map((problem) => `${problem.path}:${String(problem.line)}: ${problem.message}`);
}

describe("checkMatrix", () => {
  it("passes when definitions and rows agree", () => {
    expect(messages([definition("L15-AED-001", 3)], [row("L15-AED-001")])).toEqual([]);
  });

  it("reports a defined ID missing from the matrix once", () => {
    const result = messages([definition("L15-AED-001", 3), definition("L15-AED-001", 4)], []);
    expect(result).toEqual([
      `${SPEC}:3: L15-AED-001: defined here but missing from the matrix (${MATRIX})`,
      `${SPEC}:4: L15-AED-001: defined more than once (first at ${SPEC}:3)`,
    ]);
  });

  it("reports an ID listed twice in the matrix", () => {
    const result = messages(
      [definition("L15-AED-001", 3)],
      [row("L15-AED-001", { line: 10 }), row("L15-AED-001", { line: 11 })],
    );
    expect(result).toEqual([
      `${MATRIX}:11: L15-AED-001: listed more than once in the matrix (first at line 10)`,
    ]);
  });

  it("reports a matrix ID that is not defined", () => {
    expect(messages([], [row("L15-AED-009")])).toEqual([
      `${MATRIX}:10: L15-AED-009: listed in the matrix but not defined in any specification file`,
    ]);
  });

  it("reports an ID defined twice in the specification", () => {
    const result = messages(
      [definition("L15-AED-001", 3), definition("L15-AED-001", 8)],
      [row("L15-AED-001")],
    );
    expect(result).toEqual([`${SPEC}:8: L15-AED-001: defined more than once (first at ${SPEC}:3)`]);
  });

  it("reports a status outside the allowed list and accepts every allowed one", () => {
    expect(
      messages([definition("L15-AED-001", 3)], [row("L15-AED-001", { status: "wip" })]),
    ).toEqual([
      `${MATRIX}:10: L15-AED-001: invalid status "wip" (expected one of todo, partial, done, deferred, retired)`,
    ]);
    const accepted = [
      row("L15-AED-001", { status: "todo" }),
      row("L15-AED-002", { status: "partial", tests: ["a.test.ts"] }),
      row("L15-AED-003", { status: "done", tests: ["a.test.ts"] }),
      row("L15-AED-004", { status: "deferred", reason: "needs decision" }),
      row("L15-AED-005", { status: "retired" }),
    ];
    const definitions = accepted.map((entry, index) =>
      definition(entry.id, index + 1, entry.status === "retired"),
    );
    expect(messages(definitions, accepted)).toEqual([]);
  });

  it("reports a deferred row without a reason and accepts one with a reason", () => {
    for (const reason of [undefined, ""]) {
      expect(
        messages(
          [definition("L15-OPT-001", 3)],
          [row("L15-OPT-001", { status: "deferred", reason })],
        ),
      ).toEqual([
        `${MATRIX}:10: L15-OPT-001: status deferred requires a reason in parentheses, for example deferred (reason)`,
      ]);
    }
    expect(
      messages(
        [definition("L15-OPT-001", 3)],
        [row("L15-OPT-001", { status: "deferred", reason: "later" })],
      ),
    ).toEqual([]);
  });

  it("reports done and partial rows without tests", () => {
    for (const status of ["done", "partial"]) {
      expect(messages([definition("L15-AED-001", 3)], [row("L15-AED-001", { status })])).toEqual([
        `${MATRIX}:10: L15-AED-001: status ${status} requires tests, Tests is "-"`,
      ]);
    }
  });

  it("reports deferred rows without a reason", () => {
    for (const reason of [undefined, ""]) {
      expect(
        messages(
          [definition("L15-AED-001", 3)],
          [row("L15-AED-001", { status: "deferred", reason })],
        ),
      ).toEqual([
        `${MATRIX}:10: L15-AED-001: status deferred requires a reason in parentheses, for example deferred (reason)`,
      ]);
    }
  });

  it("reports a retired requirement that is not retired in the matrix", () => {
    expect(messages([definition("L15-AED-001", 3, true)], [row("L15-AED-001")])).toEqual([
      `${MATRIX}:10: L15-AED-001: retired in the specification (${SPEC}:3) but status is "todo", expected retired`,
    ]);
  });

  it("accepts a retired requirement marked retired in the matrix", () => {
    expect(
      messages([definition("L15-AED-001", 3, true)], [row("L15-AED-001", { status: "retired" })]),
    ).toEqual([]);
  });

  it("reports an ID defined twice only for primary definitions", () => {
    const rows = [row("L15-AED-001")];
    expect(
      messages(
        [
          definition("L15-AED-001", 3),
          definition("L15-AED-001", 4, false, "trailing"),
          definition("L15-AED-001", 5, false, "marker"),
          definition("L15-AED-001", 6, false, "marker"),
        ],
        rows,
      ),
    ).toEqual([]);
    expect(
      messages(
        [
          definition("L15-AED-001", 3, false, "trailing"),
          definition("L15-AED-001", 4, false, "trailing"),
        ],
        rows,
      ),
    ).toEqual([]);
  });

  it("reports a requirement defined only by a trailing or marker form when it is missing", () => {
    expect(
      messages(
        [
          definition("L15-CTL-001", 3, false, "trailing"),
          definition("L15-ALM-020", 4, false, "marker"),
        ],
        [],
      ),
    ).toEqual([
      `${SPEC}:3: L15-CTL-001: defined here but missing from the matrix (${MATRIX})`,
      `${SPEC}:4: L15-ALM-020: defined here but missing from the matrix (${MATRIX})`,
    ]);
  });

  it("accepts matrix rows for requirements defined by trailing and marker forms", () => {
    expect(
      messages(
        [
          definition("L15-CTL-001", 3, false, "trailing"),
          definition("L15-ALM-020", 4, false, "marker"),
        ],
        [row("L15-CTL-001"), row("L15-ALM-020")],
      ),
    ).toEqual([]);
  });

  it("reports a retired matrix row whose spec definition is not marked RETIRED", () => {
    expect(
      messages([definition("L15-AED-001", 3)], [row("L15-AED-001", { status: "retired" })]),
    ).toEqual([
      `${MATRIX}:10: L15-AED-001: marked retired in the matrix but its definition (${SPEC}:3) is not marked RETIRED`,
    ]);
    expect(
      messages(
        [definition("L15-CTL-001", 4, false, "trailing")],
        [row("L15-CTL-001", { status: "retired" })],
      ),
    ).toEqual([
      `${MATRIX}:10: L15-CTL-001: marked retired in the matrix but its definition (${SPEC}:4) is not marked RETIRED`,
    ]);
  });
});

import { describe, expect, it } from "vitest";

import { parseMatrix } from "./matrix-parser.js";

const PATH = "docs/devices/x/conformance.md";

describe("parseMatrix", () => {
  it("reads the columns of a matrix row", () => {
    const text = [
      "| Requirement | Spec | Tests | Status |",
      "| ----------- | ---- | --------- | ----- | ------ |",
      "| L15-AED-001 | [06-aed.md](06-aed.md) | - | todo |",
    ].join("\n");
    expect(parseMatrix(PATH, text)).toEqual({
      rows: [
        {
          id: "L15-AED-001",
          line: 3,

          tests: [],
          status: "todo",
          reason: undefined,
        },
      ],
      problems: [],
    });
  });

  it("splits comma separated test paths and strips code ticks", () => {
    const text = "| L15-AED-001 | s | `a/x.test.ts`, b/y.test.ts | done |";
    expect(parseMatrix(PATH, text).rows[0]?.tests).toEqual(["a/x.test.ts", "b/y.test.ts"]);
  });

  it("separates the deferral reason from the status word", () => {
    const text = "| L15-AED-001 | s | - | deferred (needs OQ-001) |";
    expect(parseMatrix(PATH, text).rows[0]).toMatchObject({
      status: "deferred",
      reason: "needs OQ-001",
    });
  });

  it("reads an unterminated reason up to the end of the cell", () => {
    const text = "| L15-AED-001 | s | - | deferred (later |";
    expect(parseMatrix(PATH, text).rows[0]).toMatchObject({ status: "deferred", reason: "later" });
  });

  it("keeps an empty reason as an empty string", () => {
    const text = "| L15-AED-001 | s | - | deferred () |";
    expect(parseMatrix(PATH, text).rows[0]).toMatchObject({ status: "deferred", reason: "" });
  });

  it("reports rows with the wrong number of columns", () => {
    const text = "| L15-AED-001 | s | todo |";
    const parsed = parseMatrix(PATH, text);
    expect(parsed.rows).toEqual([]);
    expect(parsed.problems).toEqual([
      {
        path: PATH,
        line: 1,
        message: "L15-AED-001: row has 3 columns, expected 4 (Requirement, Spec, Tests, Status)",
      },
    ]);
  });

  it("ignores lines that are not requirement rows", () => {
    const text = "Status values: `todo`.\n| not an id | a | b | c | d |";
    expect(parseMatrix(PATH, text)).toEqual({ rows: [], problems: [] });
  });
});

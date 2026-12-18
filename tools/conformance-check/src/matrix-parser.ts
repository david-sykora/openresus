import { createProblem } from "./problem.js";
import { rowRequirementId } from "./requirement-id.js";

import type { Problem } from "./problem.js";

/** Number of columns of the conformance matrix. */
const MATRIX_COLUMN_COUNT = 4;

/** Placeholder of the Tests column when a requirement has no test yet. */
export const NO_TESTS = "-";

/** One requirement row of the conformance matrix. */
export interface MatrixRow {
  readonly id: string;
  readonly line: number;
  /** Test file paths from the Tests column; empty when the column is `-`. */
  readonly tests: readonly string[];
  /** Status word (text before an optional parenthesised reason). */
  readonly status: string;
  /** Text inside the parentheses after the status, if any. */
  readonly reason: string | undefined;
}

/** Rows parsed from a matrix plus structural problems found while parsing. */
export interface ParsedMatrix {
  readonly rows: readonly MatrixRow[];
  readonly problems: readonly Problem[];
}

function splitCells(line: string): readonly string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function parseTests(cell: string): readonly string[] {
  if (cell === NO_TESTS) {
    return [];
  }
  return cell.split(",").map((entry) => entry.trim().replace(/^`(.*)`$/, "$1"));
}

function parseStatus(cell: string): Pick<MatrixRow, "status" | "reason"> {
  const open = cell.indexOf("(");
  if (open === -1) {
    return { status: cell, reason: undefined };
  }
  const close = cell.lastIndexOf(")");
  const reason = cell.slice(open + 1, close > open ? close : cell.length).trim();
  return { status: cell.slice(0, open).trim(), reason };
}

/** Parses the requirement rows of a conformance matrix file. */
export function parseMatrix(path: string, text: string): ParsedMatrix {
  const rows: MatrixRow[] = [];
  const problems: Problem[] = [];
  text.split("\n").forEach((line, index) => {
    const id = rowRequirementId(line);
    if (id === undefined) {
      return;
    }
    const lineNumber = index + 1;
    const cells = splitCells(line);
    const [, , tests = "", status = ""] = cells;
    if (cells.length !== MATRIX_COLUMN_COUNT) {
      problems.push(
        createProblem(
          path,
          lineNumber,
          `${id}: row has ${String(cells.length)} columns, expected ${String(MATRIX_COLUMN_COUNT)} (Requirement, Spec, Tests, Status)`,
        ),
      );
      return;
    }
    rows.push({
      id,
      line: lineNumber,
      tests: parseTests(tests),
      ...parseStatus(status),
    });
  });
  return { rows, problems };
}

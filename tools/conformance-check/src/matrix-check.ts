import { createProblem } from "./problem.js";
import { indexDefinitions } from "./spec-parser.js";

import type { MatrixRow } from "./matrix-parser.js";
import type { Problem } from "./problem.js";
import type { DefinedRequirement } from "./spec-parser.js";

/** Status values allowed in the Status column. */
export const VALID_STATUSES: readonly string[] = ["todo", "partial", "done", "deferred", "retired"];

/** Inputs of the matrix versus specification comparison for one device. */
export interface MatrixCheckInput {
  readonly matrixPath: string;
  readonly definitions: readonly DefinedRequirement[];
  readonly rows: readonly MatrixRow[];
}

function location(definition: DefinedRequirement): string {
  return `${definition.path}:${String(definition.line)}`;
}

/** "Defined twice" applies to primary definitions only. */
function checkDuplicateDefinitions(definitions: readonly DefinedRequirement[]): readonly Problem[] {
  const first = new Map<string, DefinedRequirement>();
  const problems: Problem[] = [];
  for (const definition of definitions.filter((entry) => entry.kind === "primary")) {
    const earlier = first.get(definition.id);
    if (earlier === undefined) {
      first.set(definition.id, definition);
    } else {
      problems.push(
        createProblem(
          definition.path,
          definition.line,
          `${definition.id}: defined more than once (first at ${location(earlier)})`,
        ),
      );
    }
  }
  return problems;
}

function checkRowFormat(path: string, row: MatrixRow): readonly Problem[] {
  const problems: Problem[] = [];
  if (!VALID_STATUSES.includes(row.status)) {
    problems.push(
      createProblem(
        path,
        row.line,
        `${row.id}: invalid status "${row.status}" (expected one of ${VALID_STATUSES.join(", ")})`,
      ),
    );
  }
  if ((row.status === "done" || row.status === "partial") && row.tests.length === 0) {
    problems.push(
      createProblem(path, row.line, `${row.id}: status ${row.status} requires tests, Tests is "-"`),
    );
  }
  if (row.status === "deferred" && (row.reason ?? "") === "") {
    problems.push(
      createProblem(
        path,
        row.line,
        `${row.id}: status deferred requires a reason in parentheses, for example deferred (reason)`,
      ),
    );
  }
  return problems;
}

function checkDuplicateRows(path: string, rows: readonly MatrixRow[]): readonly Problem[] {
  const first = new Map<string, MatrixRow>();
  const problems: Problem[] = [];
  for (const row of rows) {
    const earlier = first.get(row.id);
    if (earlier === undefined) {
      first.set(row.id, row);
    } else {
      problems.push(
        createProblem(
          path,
          row.line,
          `${row.id}: listed more than once in the matrix (first at line ${String(earlier.line)})`,
        ),
      );
    }
  }
  return problems;
}

function checkRowAgainstSpec(
  path: string,
  row: MatrixRow,
  definition: DefinedRequirement | undefined,
): readonly Problem[] {
  if (definition === undefined) {
    return [
      createProblem(
        path,
        row.line,
        `${row.id}: listed in the matrix but not defined in any specification file`,
      ),
    ];
  }
  if (definition.retired && row.status !== "retired") {
    return [
      createProblem(
        path,
        row.line,
        `${row.id}: retired in the specification (${location(definition)}) but status is "${row.status}", expected retired`,
      ),
    ];
  }
  if (!definition.retired && row.status === "retired") {
    return [
      createProblem(
        path,
        row.line,
        `${row.id}: marked retired in the matrix but its definition (${location(definition)}) is not marked RETIRED`,
      ),
    ];
  }
  return [];
}

function checkMissingRows(
  matrixPath: string,
  definitions: ReadonlyMap<string, DefinedRequirement>,
  rows: readonly MatrixRow[],
): readonly Problem[] {
  const listed = new Set(rows.map((row) => row.id));
  return [...definitions.values()]
    .filter((definition) => !listed.has(definition.id))
    .map((definition) =>
      createProblem(
        definition.path,
        definition.line,
        `${definition.id}: defined here but missing from the matrix (${matrixPath})`,
      ),
    );
}

/** Compares matrix rows with the requirements defined in the specification. */
export function checkMatrix(input: MatrixCheckInput): readonly Problem[] {
  const { matrixPath, definitions, rows } = input;
  const indexed = indexDefinitions(definitions);
  return [
    ...checkDuplicateDefinitions(definitions),
    ...checkDuplicateRows(matrixPath, rows),
    ...checkMissingRows(matrixPath, indexed, rows),
    ...rows.flatMap((row) => [
      ...checkRowFormat(matrixPath, row),
      ...checkRowAgainstSpec(matrixPath, row, indexed.get(row.id)),
    ]),
  ];
}

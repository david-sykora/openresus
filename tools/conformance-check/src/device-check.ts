import { checkMatrix } from "./matrix-check.js";
import { parseMatrix } from "./matrix-parser.js";
import { parseSpecFile } from "./spec-parser.js";
import { checkListedTests } from "./test-files.js";

import type { Problem } from "./problem.js";
import type { DefinedRequirement } from "./spec-parser.js";
import type { SourceFile } from "./test-titles.js";

/** Files of one device folder and access to the tests its matrix lists. */
export interface DeviceCheckInput {
  readonly matrix: SourceFile;
  readonly specFiles: readonly SourceFile[];
  readonly readTextFile: (path: string) => string | undefined;
}

/** Result of checking one device. */
export interface DeviceCheckResult {
  readonly problems: readonly Problem[];
  readonly definitions: readonly DefinedRequirement[];
}

/** Checks the matrix of one device against its specification files. */
export function checkDevice(input: DeviceCheckInput): DeviceCheckResult {
  const definitions = input.specFiles.flatMap((file) => parseSpecFile(file.path, file.text));
  const parsed = parseMatrix(input.matrix.path, input.matrix.text);
  return {
    definitions,
    problems: [
      ...parsed.problems,
      ...checkMatrix({ matrixPath: input.matrix.path, definitions, rows: parsed.rows }),
      ...checkListedTests(input.matrix.path, parsed.rows, input.readTextFile),
    ],
  };
}

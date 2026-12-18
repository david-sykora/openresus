import { createProblem } from "./problem.js";
import { containsRequirementId } from "./requirement-id.js";
import { blankSkippedTestTitles } from "./skipped-tests.js";

import type { MatrixRow } from "./matrix-parser.js";
import type { Problem } from "./problem.js";

const UNIT_TEST_PATTERN = /\.test\.tsx?$/;
const E2E_SPEC_PATTERN = /^e2e\/.+\.spec\.ts$/;

/**
 * Returns true for paths of test files: `*.test.ts`, `*.test.tsx` and
 * `*.spec.ts` files below the `e2e` folder.
 */
export function isTestFilePath(path: string): boolean {
  return UNIT_TEST_PATTERN.test(path) || E2E_SPEC_PATTERN.test(path);
}

function isRepositoryRelative(path: string): boolean {
  return !path.startsWith("/") && !path.includes("\\") && !path.split("/").includes("..");
}

function checkTestPath(
  matrixPath: string,
  row: MatrixRow,
  testPath: string,
  readTextFile: (path: string) => string | undefined,
): Problem | undefined {
  if (!isRepositoryRelative(testPath) || !isTestFilePath(testPath)) {
    return createProblem(
      matrixPath,
      row.line,
      `${row.id}: "${testPath}" is not a repository-relative test file path (*.test.ts, *.test.tsx or e2e/**/*.spec.ts)`,
    );
  }
  const content = readTextFile(testPath);
  if (content === undefined) {
    return createProblem(matrixPath, row.line, `${row.id}: test file ${testPath} does not exist`);
  }
  if (!containsRequirementId(content, row.id)) {
    return createProblem(
      matrixPath,
      row.line,
      `${row.id}: test file ${testPath} does not mention ${row.id}`,
    );
  }
  if (!containsRequirementId(blankSkippedTestTitles(content), row.id)) {
    return createProblem(
      matrixPath,
      row.line,
      `${row.id}: test file ${testPath} mentions ${row.id} only in skipped or todo tests, which do not test it`,
    );
  }
  return undefined;
}

/**
 * Checks that every test file listed for a row exists and mentions the requirement outside
 * skipped and todo tests.
 */
export function checkListedTests(
  matrixPath: string,
  rows: readonly MatrixRow[],
  readTextFile: (path: string) => string | undefined,
): readonly Problem[] {
  return rows
    .flatMap((row) =>
      row.tests.map((testPath) => checkTestPath(matrixPath, row, testPath, readTextFile)),
    )
    .filter((problem): problem is Problem => problem !== undefined);
}

import { checkDevice } from "./device-check.js";
import { ConformanceCheckError } from "./errors.js";
import { compareProblems, formatProblem } from "./problem.js";
import { indexDefinitions, isSpecFileName } from "./spec-parser.js";
import { isTestFilePath } from "./test-files.js";
import { checkTestTitles } from "./test-titles.js";

import type { Problem } from "./problem.js";
import type { DefinedRequirement } from "./spec-parser.js";
import type { SystemAccess } from "./system.js";
import type { SourceFile } from "./test-titles.js";

/** Process exit codes: 0 = clean, 1 = problems found, 2 = usage or configuration error. */
export type ExitCode = 0 | 1 | 2;

/** Inputs of one run of the conformance check. */
export interface CliInput {
  readonly args: readonly string[];
  readonly system: SystemAccess;
  readonly writeOut: (line: string) => void;
}

const USAGE = "Usage: conformance-check (takes no arguments)";
const MATRIX_PATH_PATTERN = /^docs\/devices\/([^/]+)\/conformance\.md$/;

function readRequired(system: SystemAccess, path: string): SourceFile {
  const text = system.readTextFile(path);
  if (text === undefined) {
    throw new ConformanceCheckError(`cannot read ${path}`);
  }
  return { path, text };
}

function directoryOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/"));
}

function baseNameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

function findMatrixPaths(files: readonly string[]): readonly string[] {
  const matrices = files.filter((path) => MATRIX_PATH_PATTERN.test(path)).sort();
  if (matrices.length === 0) {
    throw new ConformanceCheckError(
      "no docs/devices/<id>/conformance.md found; run the check from a repository checkout",
    );
  }
  return matrices;
}

interface Analysis {
  readonly problems: readonly Problem[];
  readonly deviceCount: number;
  readonly requirementCount: number;
  readonly testFileCount: number;
}

function analyse(system: SystemAccess): Analysis {
  const files = system.listFiles();
  const matrixPaths = findMatrixPaths(files);
  const problems: Problem[] = [];
  const definitions: DefinedRequirement[] = [];
  for (const matrixPath of matrixPaths) {
    const folder = directoryOf(matrixPath);
    const specFiles = files
      .filter((path) => directoryOf(path) === folder && isSpecFileName(baseNameOf(path)))
      .sort()
      .map((path) => readRequired(system, path));
    const result = checkDevice({
      matrix: readRequired(system, matrixPath),
      specFiles,
      readTextFile: system.readTextFile,
    });
    problems.push(...result.problems);
    definitions.push(...result.definitions);
  }
  const requirements = indexDefinitions(definitions);
  const testFiles = files.filter(isTestFilePath).map((path) => readRequired(system, path));
  problems.push(...checkTestTitles(testFiles, requirements));
  return {
    problems,
    deviceCount: matrixPaths.length,
    requirementCount: requirements.size,
    testFileCount: testFiles.length,
  };
}

/**
 * Runs the conformance check and returns the process exit code:
 * 0 = clean, 1 = problems found, 2 = usage or configuration error.
 */
export function runCli(input: CliInput): ExitCode {
  try {
    if (input.args.length > 0) {
      throw new ConformanceCheckError(USAGE);
    }
    const analysis = analyse(input.system);
    const problems = [...analysis.problems].sort(compareProblems);
    for (const problem of problems) {
      input.writeOut(formatProblem(problem));
    }
    if (problems.length > 0) {
      input.writeOut(
        `conformance-check: ${String(problems.length)} problem(s) in ${String(analysis.deviceCount)} device(s)`,
      );
      return 1;
    }
    input.writeOut(
      `conformance-check: clean (${String(analysis.deviceCount)} device(s), ${String(analysis.requirementCount)} requirement(s), ${String(analysis.testFileCount)} test file(s))`,
    );
    return 0;
  } catch (error: unknown) {
    // Usage and configuration problems are reported as a readable message with
    // exit code 2; anything else is a defect in the tool and is rethrown.
    if (error instanceof ConformanceCheckError) {
      input.writeOut(`conformance-check: ${error.message}`);
      return 2;
    }
    throw error;
  }
}

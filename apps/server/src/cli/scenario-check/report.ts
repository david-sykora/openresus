import { MAX_IMPORT_PROBLEMS } from "@openresus/protocol";
import type { ScenarioImportIssue, ScenarioImportProblem } from "@openresus/protocol";
import type { ScenarioReferences } from "@openresus/scenario-engine";

import { importScenarioFile } from "../../domain/scenarios/scenario-import.js";

/** The result of checking one file: the lines to print and whether the file can be imported. */
export interface FileReport {
  readonly valid: boolean;
  readonly lines: readonly string[];
}

function paramsText(issue: ScenarioImportIssue): string {
  const params = Object.entries(issue.params)
    .map(([key, value]) => `${key}=${String(value)}`)
    .join(", ");
  return params.length === 0 ? "" : ` (${params})`;
}

function whereText(issue: ScenarioImportIssue): string {
  return issue.path.length === 0 ? "" : ` at ${issue.path}`;
}

/** `<file>:<line>:<column>: <code> at <path> (<params>)`; the position only for a YAML error. */
function problemLine(file: string, problem: ScenarioImportProblem): string {
  const position =
    problem.line === undefined || problem.column === undefined
      ? ""
      : `:${String(problem.line)}:${String(problem.column)}`;
  return `${file}${position}: ${problem.code}${whereText(problem)}${paramsText(problem)}`;
}

function warningLine(file: string, warning: ScenarioImportIssue): string {
  return `${file}: warning: ${warning.code}${whereText(warning)}${paramsText(warning)}`;
}

function verdict(warnings: number): string {
  if (warnings === 0) {
    return "valid";
  }
  return `valid with ${String(warnings)} ${warnings === 1 ? "warning" : "warnings"}`;
}

/**
 * Checks the text of one scenario file with the rules of the import in the setup (the YAML source
 * and its limits, the language rule, the validator with the references of the server, at most 20
 * problems), and describes the result as lines for the terminal. Nothing is stored.
 *
 * @param file - The name of the file as the author wrote it, for the lines.
 * @param text - The text of the file.
 * @param references - The rhythm ids and vital names of the patient model.
 * @returns The lines (problems or warnings first, the verdict last) and whether the file is valid.
 */
export function reportFile(file: string, text: string, references: ScenarioReferences): FileReport {
  const result = importScenarioFile(text, references);
  if (result.kind === "ready") {
    return {
      valid: true,
      lines: [
        ...result.warnings.map((warning) => warningLine(file, warning)),
        `${file}: ${verdict(result.warnings.length)}`,
      ],
    };
  }
  const rest =
    result.more === 0
      ? []
      : [
          `${file}: and ${String(result.more)} more ${result.more === 1 ? "problem" : "problems"} (the first ${String(MAX_IMPORT_PROBLEMS)} are listed)`,
        ];
  return {
    valid: false,
    lines: [
      ...result.problems.map((problem) => problemLine(file, problem)),
      ...rest,
      `${file}: invalid`,
    ],
  };
}

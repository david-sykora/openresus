import { validateScenario } from "@openresus/scenario-engine/authoring";
import type { ScenarioIssue } from "@openresus/scenario-engine/authoring";

import { generateScenarioModuleSource } from "./generate.js";
import { parseYamlDocument } from "./yaml-document.js";

import type { SourceFormatter } from "./generate.js";
import type { GeneratedFile } from "./plan.js";
import type { SystemAccess } from "./system.js";

/** Folder of the scenario YAML files. */
export const SCENARIOS_DIR = "scenarios";

/** Generated module with the built-in scenarios. */
export const SCENARIOS_OUTPUT = "packages/scenario-engine/src/builtin/scenarios.generated.ts";

const YAML_SUFFIX = ".yaml";

/** The scenarios are valid: this is the generated file. */
export interface ScenariosReady {
  readonly kind: "ready";
  readonly file: GeneratedFile;
  readonly scenarioCount: number;
  /** One text per warning, each starting with the file path. */
  readonly warnings: readonly string[];
}

/** The scenarios have problems; nothing can be generated. */
export interface ScenariosProblems {
  readonly kind: "problems";
  readonly problems: readonly string[];
}

/** What to do with the scenario files. */
export type ScenariosPlan = ScenariosReady | ScenariosProblems;

/** What a scenario refers to outside itself. */
export interface ScenarioReferenceData {
  readonly rhythmIds: readonly string[];
  readonly vitalNames: readonly string[];
  readonly perfusingRhythmIds?: readonly string[];
}

function describeIssue(path: string, issue: ScenarioIssue): string {
  const params = Object.entries(issue.params)
    .map(([key, value]) => `${key}=${String(value)}`)
    .join(", ");
  const where = issue.path.length === 0 ? "" : ` at ${issue.path}`;
  return `${path}: ${issue.code}${where}${params.length === 0 ? "" : ` (${params})`}`;
}

interface CheckedFile {
  readonly definition: unknown;
  readonly id: string;
  readonly problems: readonly string[];
  readonly warnings: readonly string[];
}

function checkFile(
  system: SystemAccess,
  name: string,
  references: ScenarioReferenceData,
): CheckedFile {
  const path = `${SCENARIOS_DIR}/${name}`;
  const parsed = parseYamlDocument(system.readTextFile(path) ?? "", path);
  if ("problem" in parsed) {
    return { definition: undefined, id: name, problems: [parsed.problem], warnings: [] };
  }
  const result = validateScenario(parsed.value, references);
  return {
    definition: result.definition,
    id: result.definition?.id ?? name,
    problems: result.errors.map((issue) => describeIssue(path, issue)),
    warnings: result.warnings.map((issue) => describeIssue(path, issue)),
  };
}

function duplicateProblems(checked: readonly CheckedFile[]): readonly string[] {
  const seen = new Set<string>();
  const problems: string[] = [];
  for (const file of checked) {
    if (file.definition === undefined) {
      continue;
    }
    if (seen.has(file.id)) {
      problems.push(`duplicate scenario id '${file.id}'`);
    }
    seen.add(file.id);
  }
  return problems;
}

/**
 * Reads every `scenarios/*.yaml` file (in file name order), validates it with `validateScenario`
 * against the rhythm ids and vital names of the patient model, and renders the generated module.
 * Nothing is written.
 *
 * @param system - File system access.
 * @param format - Formatter for the generated source.
 * @param references - The rhythm ids and vital names that exist.
 * @returns The file to write and the warnings, or the problems found.
 */
export async function planScenarios(
  system: SystemAccess,
  format: SourceFormatter,
  references: ScenarioReferenceData,
): Promise<ScenariosPlan> {
  const names = system.listFiles(SCENARIOS_DIR).filter((name) => name.endsWith(YAML_SUFFIX));
  if (names.length === 0) {
    return {
      kind: "problems",
      problems: [`${SCENARIOS_DIR}: no ${YAML_SUFFIX} files found`],
    };
  }
  const checked = names.map((name) => checkFile(system, name, references));
  const problems = [...checked.flatMap((file) => file.problems), ...duplicateProblems(checked)];
  if (problems.length > 0) {
    return { kind: "problems", problems };
  }
  const definitions = checked.map((file) => file.definition);
  return {
    kind: "ready",
    file: {
      path: SCENARIOS_OUTPUT,
      source: await generateScenarioModuleSource(definitions, format),
    },
    scenarioCount: definitions.length,
    warnings: checked.flatMap((file) => file.warnings),
  };
}

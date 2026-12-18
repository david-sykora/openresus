import { createHash } from "node:crypto";

import {
  ImportedDefinitionSchema,
  MAX_IMPORT_ISSUE_TEXT_LENGTH,
  MAX_IMPORT_PROBLEMS,
  STORED_IMPORT_FILE_NAME_LENGTH,
} from "@openresus/protocol";
import type {
  ScenarioImportIssue,
  ScenarioImportProblem,
  ScenarioImportedPayload,
  TextLocale,
} from "@openresus/protocol";
import {
  canonicalJson,
  checkImportedScenario,
  importedScenarioId,
  withImportedId,
} from "@openresus/scenario-engine";
import type {
  ScenarioDefinition,
  ScenarioIssue,
  ScenarioReferences,
} from "@openresus/scenario-engine";

import { findLongList } from "./list-limit.js";
import { readYamlSource } from "./yaml-source.js";

/** The warning of the validator the instructor never sees (SI-05). */
const HIDDEN_WARNING_CODE = "deteriorationWithoutRecovery";

/** A file that can be imported. */
export interface ImportReady {
  readonly kind: "ready";
  /** The definition with the id of the import, deep-frozen. */
  readonly definition: ScenarioDefinition;
  /** SHA-256 of the definition without its id, as canonical JSON (SI-06). */
  readonly sha256: string;
  /** The languages that occur in the file before normalisation, in `TEXT_LOCALES` order. */
  readonly languages: readonly TextLocale[];
  /** The warnings of the validator the instructor sees. */
  readonly warnings: readonly ScenarioImportIssue[];
}

/** A file with problems; nothing may be stored. */
export interface ImportProblems {
  readonly kind: "problems";
  /** At most 20 problems. */
  readonly problems: readonly ScenarioImportProblem[];
  /** How many more problems there were. */
  readonly more: number;
}

/** The result of {@link importScenarioFile}. */
export type ImportResult = ImportReady | ImportProblems;

function cut(text: string): string {
  return text.slice(0, MAX_IMPORT_ISSUE_TEXT_LENGTH);
}

/**
 * An issue of the validator as the answer carries it: the path and the values cut to the length
 * the schema allows.
 *
 * @param issue - The issue of the validator.
 * @returns The issue for the answer.
 */
export function toImportIssue(issue: ScenarioIssue): ScenarioImportIssue {
  return {
    code: issue.code,
    path: cut(issue.path),
    params: Object.fromEntries(
      Object.entries(issue.params).map(([key, value]): [string, string | number | boolean] => [
        cut(key),
        typeof value === "string" ? cut(value) : value,
      ]),
    ),
  };
}

function problemsOf(problems: readonly ScenarioImportProblem[]): ImportProblems {
  return {
    kind: "problems",
    problems: problems.slice(0, MAX_IMPORT_PROBLEMS),
    more: Math.max(0, problems.length - MAX_IMPORT_PROBLEMS),
  };
}

/**
 * Parses and validates the text of a scenario file (SI-02 to SI-06): the safe YAML loader, the
 * limit of the lists, the language rule of an import, `validateScenario` against the references,
 * then the id from the SHA-256 of the normalised definition. Nothing is stored.
 *
 * @param source - The text of the file.
 * @param references - The rhythm ids and vital names of the patient model, built once.
 * @returns The scenario to store, or the problems (at most 20 and the number of the rest).
 */
export function importScenarioFile(source: string, references: ScenarioReferences): ImportResult {
  const read = readYamlSource(source);
  if (read.kind === "problem") {
    return problemsOf([read.problem]);
  }
  const longList = findLongList(read.value);
  if (longList !== undefined) {
    // The same problem the validator gives for a list that is only a little too long.
    return problemsOf([
      { code: "schema", path: cut(longList.join(".")), params: { zodCode: "too_big" } },
    ]);
  }
  const check = checkImportedScenario(read.value, references);
  if (!check.ok || check.definition === undefined) {
    return problemsOf(check.errors.map(toImportIssue));
  }
  const sha256 = createHash("sha256").update(canonicalJson(check.definition)).digest("hex");
  return {
    kind: "ready",
    definition: withImportedId(check.definition, importedScenarioId(sha256)),
    sha256,
    languages: check.languages,
    warnings: check.warnings
      .filter((warning) => warning.code !== HIDDEN_WARNING_CODE)
      .map(toImportIssue),
  };
}

/**
 * The file name as it is stored and shown: as the browser gives it, without a path,
 * cut to 120 characters. It is text only; the extension is not checked.
 *
 * @param fileName - The name the client sent.
 * @returns The name to store; never empty.
 */
export function storedFileName(fileName: string): string {
  const lastSegment = fileName
    .split(/[/\\]/u)
    .filter((segment) => segment.length > 0)
    .at(-1);
  return (lastSegment ?? fileName).slice(0, STORED_IMPORT_FILE_NAME_LENGTH);
}

/**
 * The payload of the entry `scenarioImported` of a file that can be imported (SI-08).
 *
 * @param ready - The checked file.
 * @param fileName - The name the client sent.
 * @returns The payload; the definition is the JSON of the frozen definition.
 */
export function importedPayloadOf(ready: ImportReady, fileName: string): ScenarioImportedPayload {
  return {
    scenarioId: ready.definition.id,
    fileName: storedFileName(fileName),
    sha256: ready.sha256,
    languages: [...ready.languages],
    warnings: [...ready.warnings],
    definition: ImportedDefinitionSchema.parse(JSON.parse(JSON.stringify(ready.definition))),
  };
}

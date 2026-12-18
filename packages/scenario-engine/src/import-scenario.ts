import { ScenarioIdSchema } from "@openresus/protocol";
import type { TextLocale } from "@openresus/protocol";

import { deepFreeze } from "./deep-freeze.js";
import { normalizeImportedTexts } from "./import-texts.js";
import { ScenarioFileSchema } from "./schema.js";
import { validateScenario } from "./validate.js";

import type { ScenarioIssue } from "./issues.js";
import type { ScenarioDefinition } from "./schema.js";
import type { ScenarioReferences } from "./validate-references.js";

/** The prefix of the id of every imported scenario; no built-in scenario id starts with it (SI-06). */
export const IMPORT_ID_PREFIX = "import-";

/** Number of hex digits of the SHA-256 that the id of an imported scenario carries. */
export const IMPORT_ID_HEX_DIGITS = 8;

/** The id a file is validated with: the `id` written in the file is ignored. */
export const IMPORT_PLACEHOLDER_ID = "import";

/** The result of {@link checkImportedScenario}. */
export interface ImportCheck {
  /** `true` when there is no problem (warnings do not count). */
  readonly ok: boolean;
  /** The validated definition with the placeholder id; absent when there is a problem. */
  readonly definition?: ScenarioDefinition;
  /** The languages that occur in the file before the normalisation, in `TEXT_LOCALES` order. */
  readonly languages: readonly TextLocale[];
  readonly errors: readonly ScenarioIssue[];
  /** Every warning of the validator, also `deteriorationWithoutRecovery`. */
  readonly warnings: readonly ScenarioIssue[];
}

/** The `en` of a text the file has no language for would be reported twice: by the text and by the validator. */
function withoutDuplicates(
  errors: readonly ScenarioIssue[],
  textProblems: readonly ScenarioIssue[],
): readonly ScenarioIssue[] {
  const reported = new Set(textProblems.map((problem) => `${problem.path}.en`));
  return errors.filter((error) => !(error.code === "schema" && reported.has(error.path)));
}

/**
 * Checks the parsed text of a scenario file for import (SI-03, SI-04): the id of the file is
 * replaced, every text gets an English text (a file may be written in any one language)
 * and the result is validated like a built-in scenario. Pure.
 *
 * @param input - The parsed file, not yet trusted.
 * @param references - The rhythm ids and vital names that exist.
 * @returns The validated definition, or the problems; the languages and the warnings in both cases.
 */
export function checkImportedScenario(input: unknown, references: ScenarioReferences): ImportCheck {
  const normalized = normalizeImportedTexts(input);
  const withId =
    typeof normalized.value === "object" &&
    normalized.value !== null &&
    !Array.isArray(normalized.value)
      ? { ...normalized.value, id: IMPORT_PLACEHOLDER_ID }
      : normalized.value;
  const result = validateScenario(withId, references);
  const errors = [
    ...normalized.textProblems,
    ...withoutDuplicates(result.errors, normalized.textProblems),
  ];
  const { definition } = result;
  return errors.length > 0 || definition === undefined
    ? { ok: false, languages: normalized.languages, errors, warnings: result.warnings }
    : { ok: true, definition, languages: normalized.languages, errors, warnings: result.warnings };
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    const items: readonly unknown[] = value;
    return items.map(canonical);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, child]) => child !== undefined)
        .toSorted(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
        .map(([key, child]): [string, unknown] => [key, canonical(child)]),
    );
  }
  return value;
}

/**
 * The canonical JSON of a value: the keys of every map sorted, no white space, so the same
 * definition always has the same text whatever the order of the keys in the file was (SI-06).
 *
 * @param value - A JSON value.
 * @returns The text.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonical(value));
}

/**
 * The id of an imported scenario (SI-06): the prefix and the first 8 hex digits of the
 * SHA-256 of the definition as canonical JSON.
 *
 * @param sha256 - The SHA-256 as 64 lower case hex digits.
 * @returns The scenario id.
 */
export function importedScenarioId(sha256: string): string {
  return `${IMPORT_ID_PREFIX}${sha256.slice(0, IMPORT_ID_HEX_DIGITS)}`;
}

/**
 * The definition of an import with its own id, deep-frozen (SI-06).
 *
 * @param definition - The validated definition of {@link checkImportedScenario}.
 * @param scenarioId - The id of the import (see {@link importedScenarioId}).
 * @returns The definition that is stored and played.
 */
export function withImportedId(
  definition: ScenarioDefinition,
  scenarioId: string,
): ScenarioDefinition {
  return deepFreeze({ ...definition, id: ScenarioIdSchema.parse(scenarioId) });
}

/**
 * Reads the definition of an imported scenario back from the run record (SI-08, SI-09): it is
 * validated with `ScenarioFileSchema` and deep-frozen.
 *
 * @param stored - The `definition` of a `scenarioImported` entry.
 * @returns The definition; `undefined` when it is not a valid scenario file.
 */
export function parseImportedDefinition(stored: unknown): ScenarioDefinition | undefined {
  const parsed = ScenarioFileSchema.safeParse(stored);
  return parsed.success ? deepFreeze(parsed.data) : undefined;
}

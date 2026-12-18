import { z } from "zod";

import { ScenarioIdSchema } from "./catalogue-ids.js";
import { TextLocaleSchema, TEXT_LOCALES } from "./localized-text.js";

/** Most UTF-8 bytes the text of an imported scenario file may have: 256 KiB (SI-01). */
export const MAX_SCENARIO_IMPORT_BYTES = 256 * 1024;

/**
 * Body limit of `POST /api/sessions/:id/scenario-import` in bytes: 384 KiB, room for the JSON
 * escaping (SI-01).
 */
export const SCENARIO_IMPORT_BODY_LIMIT_BYTES = 384 * 1024;

/** Longest file name the request may carry, in characters (SI-01). */
export const MAX_IMPORT_FILE_NAME_LENGTH = 255;

/** Longest file name that is stored and shown, in characters: a longer name is cut (SI-01). */
export const STORED_IMPORT_FILE_NAME_LENGTH = 120;

/** Most problems an answer lists; the rest are counted in `more` (SI-04). */
export const MAX_IMPORT_PROBLEMS = 20;

/** Most warnings of an import (every phase, every transition and every deterioration can have one). */
export const MAX_IMPORT_WARNINGS = 200;

/** Longest code, path or text value of a problem, in characters. */
export const MAX_IMPORT_ISSUE_TEXT_LENGTH = 200;

// Literal pattern (no RegExp constructor): the SHA-256 of a definition as 64 lower case hex digits.
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/u;

/**
 * Body of `POST /api/sessions/:id/scenario-import` (SI-01): the file name (1 to 255 characters,
 * stored cut to 120) and the text of the YAML file, at most 256 KiB in UTF-8.
 */
export const ScenarioImportRequestSchema = z
  .strictObject({
    fileName: z.string().min(1).max(MAX_IMPORT_FILE_NAME_LENGTH),
    // At most this many characters is a cheap first limit; the refinement below counts the UTF-8 bytes.
    source: z.string().max(MAX_SCENARIO_IMPORT_BYTES),
  })
  .refine(
    (request) => new TextEncoder().encode(request.source).length <= MAX_SCENARIO_IMPORT_BYTES,
    { message: "the text of the file has more than 256 KiB", path: ["source"] },
  );

/** The value of a parameter of an issue. */
const IssueParamSchema = z.union([
  z.string().max(MAX_IMPORT_ISSUE_TEXT_LENGTH),
  z.number(),
  z.boolean(),
]);

/**
 * One issue of the validator as the server answers it (SI-04): a code, the dotted path of the
 * place and the values the wording needs; no text. The codes are those of the scenario validator
 * (`SCENARIO_ISSUE_CODES` of `@openresus/scenario-engine`) and `yaml`.
 */
export const ScenarioImportIssueSchema = z.strictObject({
  code: z.string().min(1).max(MAX_IMPORT_ISSUE_TEXT_LENGTH),
  path: z.string().max(MAX_IMPORT_ISSUE_TEXT_LENGTH),
  params: z.record(z.string().max(MAX_IMPORT_ISSUE_TEXT_LENGTH), IssueParamSchema),
});

/**
 * A problem of a file that cannot be imported (SI-02, SI-04): an issue; a YAML error also carries
 * the `line` and `column` (1-based) and has no path.
 */
export const ScenarioImportProblemSchema = z.strictObject({
  ...ScenarioImportIssueSchema.shape,
  line: z.int().positive().optional(),
  column: z.int().positive().optional(),
});

/** Answer for a file with problems: nothing was stored (SI-05). */
export const ScenarioImportInvalidAnswerSchema = z.strictObject({
  status: z.literal("invalid"),
  /** At most 20 problems. */
  problems: z.array(ScenarioImportProblemSchema).max(MAX_IMPORT_PROBLEMS),
  /** How many more problems the server found and did not list. */
  more: z.int().nonnegative(),
});

/** What the instructor needs to know about an imported scenario (SI-05, SI-11). */
const importedFields = {
  scenarioId: ScenarioIdSchema,
  /** The file name as stored: no path, at most 120 characters. */
  fileName: z.string().min(1).max(STORED_IMPORT_FILE_NAME_LENGTH),
  /** The languages that occur in the file before normalisation, in `TEXT_LOCALES` order. */
  languages: z.array(TextLocaleSchema).min(1).max(TEXT_LOCALES.length),
  /** The warnings of the validator without `deteriorationWithoutRecovery`. */
  warnings: z.array(ScenarioImportIssueSchema).max(MAX_IMPORT_WARNINGS),
} as const;

/** Answer for a valid file: it is imported and selected (SI-05). */
export const ScenarioImportImportedAnswerSchema = z.strictObject({
  status: z.literal("imported"),
  ...importedFields,
});

/** Answer of `POST /api/sessions/:id/scenario-import`: an expected outcome, not an API error (SI-05). */
export const ScenarioImportAnswerSchema = z.discriminatedUnion("status", [
  ScenarioImportInvalidAnswerSchema,
  ScenarioImportImportedAnswerSchema,
]);

/**
 * The normalised definition of an imported scenario as the run record stores it. The package
 * `scenario-engine` validates it with `ScenarioFileSchema` on write and on read; here it is a JSON
 * object (the protocol does not depend on the engine).
 */
export const ImportedDefinitionSchema = z.record(z.string(), z.json());

/** An imported scenario of a session with its definition (SI-11). */
export const ImportedScenarioSchema = z.strictObject({
  ...importedFields,
  definition: ImportedDefinitionSchema,
});

/** Payload of the entry `scenarioImported` (SI-08): the imported scenario and the SHA-256 of its definition. */
export const ScenarioImportedPayloadSchema = z.strictObject({
  ...importedFields,
  /** SHA-256 of the normalised definition as canonical JSON, 64 lower case hex digits. */
  sha256: z.string().regex(SHA256_HEX_PATTERN),
  definition: ImportedDefinitionSchema,
});

/** Answer of `GET /api/sessions/:id/imported-scenarios` (SI-11): each imported id once, newest first. */
export const ImportedScenariosResponseSchema = z.strictObject({
  imports: z.array(ImportedScenarioSchema),
});

/** Body of the scenario import. */
export type ScenarioImportRequest = z.infer<typeof ScenarioImportRequestSchema>;

/** One issue of the validator in an answer. */
export type ScenarioImportIssue = z.infer<typeof ScenarioImportIssueSchema>;

/** One problem of a file that cannot be imported. */
export type ScenarioImportProblem = z.infer<typeof ScenarioImportProblemSchema>;

/** The answer for a file with problems. */
export type ScenarioImportInvalidAnswer = z.infer<typeof ScenarioImportInvalidAnswerSchema>;

/** The answer for an imported file. */
export type ScenarioImportImportedAnswer = z.infer<typeof ScenarioImportImportedAnswerSchema>;

/** Answer of the scenario import. */
export type ScenarioImportAnswer = z.infer<typeof ScenarioImportAnswerSchema>;

/** An imported scenario of a session with its definition. */
export type ImportedScenario = z.infer<typeof ImportedScenarioSchema>;

/** Payload of the entry `scenarioImported`. */
export type ScenarioImportedPayload = z.infer<typeof ScenarioImportedPayloadSchema>;

/** Answer of the list of the imported scenarios of a session. */
export type ImportedScenariosResponse = z.infer<typeof ImportedScenariosResponseSchema>;

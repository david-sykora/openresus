import { describe, expect, it } from "vitest";

import { EventLogEntrySchema } from "./event-log.js";
import {
  ImportedScenariosResponseSchema,
  MAX_IMPORT_PROBLEMS,
  MAX_SCENARIO_IMPORT_BYTES,
  STORED_IMPORT_FILE_NAME_LENGTH,
  ScenarioImportAnswerSchema,
  ScenarioImportProblemSchema,
  ScenarioImportRequestSchema,
  ScenarioImportedPayloadSchema,
} from "./scenario-import.js";

const SHA = "a".repeat(64);
const IMPORTED = {
  scenarioId: "import-1a2b3c4d",
  fileName: "moje.yaml",
  languages: ["cs"],
  warnings: [{ code: "unreachablePhase", path: "phases.2", params: { phaseId: "x" } }],
};

describe("SI-01 ScenarioImportRequestSchema", () => {
  it("SI-01 accepts a file name and a text", () => {
    expect(
      ScenarioImportRequestSchema.safeParse({ fileName: "a.yaml", source: "id: x" }).success,
    ).toBe(true);
  });

  it("SI-01 accepts an empty text (the server answers it as a problem)", () => {
    expect(ScenarioImportRequestSchema.safeParse({ fileName: "a.yaml", source: "" }).success).toBe(
      true,
    );
  });

  it("SI-01 accepts a file name of 255 characters and refuses 256 and an empty one", () => {
    const request = (fileName: string): unknown => ({ fileName, source: "x" });

    expect(ScenarioImportRequestSchema.safeParse(request("a".repeat(255))).success).toBe(true);
    expect(ScenarioImportRequestSchema.safeParse(request("a".repeat(256))).success).toBe(false);
    expect(ScenarioImportRequestSchema.safeParse(request("")).success).toBe(false);
  });

  it("SI-01 accepts a text of exactly 256 KiB and refuses one byte more", () => {
    const request = (source: string): unknown => ({ fileName: "a.yaml", source });

    expect(
      ScenarioImportRequestSchema.safeParse(request("a".repeat(MAX_SCENARIO_IMPORT_BYTES))).success,
    ).toBe(true);
    expect(
      ScenarioImportRequestSchema.safeParse(request("a".repeat(MAX_SCENARIO_IMPORT_BYTES + 1)))
        .success,
    ).toBe(false);
  });

  it("SI-01 counts the limit in UTF-8 bytes, not in characters", () => {
    // Two bytes per character: 131 073 characters are 262 146 bytes.
    const source = "ě".repeat(MAX_SCENARIO_IMPORT_BYTES / 2 + 1);

    expect(ScenarioImportRequestSchema.safeParse({ fileName: "a.yaml", source }).success).toBe(
      false,
    );
    expect(
      ScenarioImportRequestSchema.safeParse({
        fileName: "a.yaml",
        source: "ě".repeat(MAX_SCENARIO_IMPORT_BYTES / 2),
      }).success,
    ).toBe(true);
  });

  it("SI-01 is strict: an unknown field and a missing field are refused", () => {
    expect(
      ScenarioImportRequestSchema.safeParse({ fileName: "a", source: "x", extra: 1 }).success,
    ).toBe(false);
    expect(ScenarioImportRequestSchema.safeParse({ fileName: "a" }).success).toBe(false);
    expect(ScenarioImportRequestSchema.safeParse({ source: "x" }).success).toBe(false);
  });
});

describe("SI-05 ScenarioImportAnswerSchema", () => {
  it("SI-05 accepts the answer for a file with problems, a YAML problem with line and column", () => {
    const answer = {
      status: "invalid",
      problems: [
        { code: "yaml", path: "", params: { yamlCode: "DUPLICATE_KEY" }, line: 3, column: 1 },
        { code: "schema", path: "phases.0.title", params: { zodCode: "invalid_type" } },
      ],
      more: 4,
    };

    expect(ScenarioImportAnswerSchema.parse(answer)).toEqual(answer);
  });

  it("SI-05 accepts at most 20 problems and refuses 21 or a negative count of the rest", () => {
    const problem = { code: "schema", path: "title", params: {} };
    const invalid = (count: number, more: number): unknown => ({
      status: "invalid",
      problems: Array.from({ length: count }, () => problem),
      more,
    });

    expect(ScenarioImportAnswerSchema.safeParse(invalid(MAX_IMPORT_PROBLEMS, 0)).success).toBe(
      true,
    );
    expect(ScenarioImportAnswerSchema.safeParse(invalid(MAX_IMPORT_PROBLEMS + 1, 0)).success).toBe(
      false,
    );
    expect(ScenarioImportAnswerSchema.safeParse(invalid(1, -1)).success).toBe(false);
  });

  it("SI-05 a line or a column of a problem is a positive integer", () => {
    const problem = (line: number): unknown => ({ code: "yaml", path: "", params: {}, line });

    expect(ScenarioImportProblemSchema.safeParse(problem(1)).success).toBe(true);
    expect(ScenarioImportProblemSchema.safeParse(problem(0)).success).toBe(false);
    expect(ScenarioImportProblemSchema.safeParse(problem(1.5)).success).toBe(false);
  });

  it("SI-05 accepts the answer for an imported file", () => {
    const answer = { status: "imported", ...IMPORTED };

    expect(ScenarioImportAnswerSchema.parse(answer)).toEqual(answer);
  });

  it("SI-05 refuses an imported answer without a language, with an unknown language or a long file name", () => {
    const imported = (changes: Readonly<Record<string, unknown>>): unknown => ({
      status: "imported",
      ...IMPORTED,
      ...changes,
    });

    expect(ScenarioImportAnswerSchema.safeParse(imported({ languages: [] })).success).toBe(false);
    expect(ScenarioImportAnswerSchema.safeParse(imported({ languages: ["de"] })).success).toBe(
      false,
    );
    expect(
      ScenarioImportAnswerSchema.safeParse(
        imported({ fileName: "a".repeat(STORED_IMPORT_FILE_NAME_LENGTH) }),
      ).success,
    ).toBe(true);
    expect(
      ScenarioImportAnswerSchema.safeParse(
        imported({ fileName: "a".repeat(STORED_IMPORT_FILE_NAME_LENGTH + 1) }),
      ).success,
    ).toBe(false);
    expect(ScenarioImportAnswerSchema.safeParse({ status: "other" }).success).toBe(false);
  });

  it("SI-05 an imported scenario id is a kebab-case key", () => {
    expect(
      ScenarioImportAnswerSchema.safeParse({
        status: "imported",
        ...IMPORTED,
        scenarioId: "Import_1",
      }).success,
    ).toBe(false);
  });
});

describe("SI-11 ImportedScenariosResponseSchema", () => {
  const imported = { ...IMPORTED, definition: { id: "import-1a2b3c4d", phases: [{ id: "a" }] } };

  it("SI-11 accepts an empty list and a list of imports with their definitions", () => {
    expect(ImportedScenariosResponseSchema.parse({ imports: [] })).toEqual({ imports: [] });
    expect(ImportedScenariosResponseSchema.parse({ imports: [imported] })).toEqual({
      imports: [imported],
    });
  });

  it("SI-11 refuses a definition that is not an object and a field the schema does not know", () => {
    expect(
      ImportedScenariosResponseSchema.safeParse({ imports: [{ ...imported, definition: [] }] })
        .success,
    ).toBe(false);
    expect(
      ImportedScenariosResponseSchema.safeParse({ imports: [{ ...imported, sha256: SHA }] })
        .success,
    ).toBe(false);
  });
});

describe("SI-12 the entry scenarioImported", () => {
  const payload = { ...IMPORTED, sha256: SHA, definition: { id: "import-1a2b3c4d" } };

  it("SI-12 ScenarioImportedPayloadSchema accepts the payload and refuses a bad hash", () => {
    expect(ScenarioImportedPayloadSchema.safeParse(payload).success).toBe(true);
    expect(
      ScenarioImportedPayloadSchema.safeParse({ ...payload, sha256: "A".repeat(64) }).success,
    ).toBe(false);
    expect(
      ScenarioImportedPayloadSchema.safeParse({ ...payload, sha256: "a".repeat(63) }).success,
    ).toBe(false);
    expect(ScenarioImportedPayloadSchema.safeParse({ ...payload, definition: "x" }).success).toBe(
      false,
    );
  });

  it("SI-12 the event log accepts the entry with the source instructor", () => {
    const entry = {
      seq: 3,
      sessionTimeMs: 500,
      source: "instructor",
      type: "scenarioImported",
      payload,
    };

    expect(EventLogEntrySchema.safeParse(entry).success).toBe(true);
    expect(EventLogEntrySchema.safeParse({ ...entry, payload: {} }).success).toBe(false);
  });
});

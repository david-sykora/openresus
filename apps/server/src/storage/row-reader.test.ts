import { describe, expect, it } from "vitest";
import { z } from "zod";

import { StorageCorruptionError, StorageValidationError } from "./errors.js";
import { createRecordingLogger } from "./fixtures.test-support.js";
import {
  JsonValueSchema,
  describeIssues,
  jsonText,
  readRow,
  toJsonText,
  validateInput,
} from "./row-reader.js";

const RowSchema = z.strictObject({
  name: z.string().min(1),
  data: jsonText(z.strictObject({ count: z.int() })),
});

describe("describeIssues", () => {
  it("lists path and message of every issue without the rejected value", () => {
    const result = RowSchema.safeParse({ name: "", data: '{"count":"secret-text"}' });
    expect(result.success).toBe(false);
    if (result.success) {
      return;
    }
    const problems = describeIssues(result.error);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/^name: /u);
    expect(problems[1]).toMatch(/^data\.count: /u);
    expect(problems.join("\n")).not.toContain("secret-text");
  });

  it("names the root of the row when the issue has no path", () => {
    const result = RowSchema.safeParse("not a row");
    expect(result.success).toBe(false);
    if (result.success) {
      return;
    }
    expect(describeIssues(result.error)[0]).toMatch(/^\(row\): /u);
  });
});

describe("readRow", () => {
  it("returns the validated row", () => {
    const logger = createRecordingLogger();
    const row = readRow(RowSchema, { name: "a", data: '{"count":3}' }, "things", logger);
    expect(row).toEqual({ name: "a", data: { count: 3 } });
    expect(logger.records).toEqual([]);
  });

  it("logs and throws StorageCorruptionError for a corrupt row, never returning it", () => {
    const logger = createRecordingLogger();
    const read = (): unknown =>
      readRow(RowSchema, { name: "a", data: '{"count":"x"}' }, "things", logger);
    expect(read).toThrow(StorageCorruptionError);
    expect(logger.records).toHaveLength(1);
    expect(logger.records[0]?.context.table).toBe("things");
    expect(logger.records[0]?.context.problems).toHaveLength(1);
    expect(logger.records[0]?.message).toBe("corrupt row in the database");
  });

  it("reports JSON text that is not JSON as an issue of the column", () => {
    const logger = createRecordingLogger();
    try {
      readRow(RowSchema, { name: "a", data: "{broken" }, "things", logger);
      expect.unreachable("readRow must throw");
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(StorageCorruptionError);
      if (error instanceof StorageCorruptionError) {
        expect(error.problems).toEqual(["data: not valid JSON"]);
        expect(error.message).not.toContain("broken");
      }
    }
  });

  it("rejects columns the schema does not know", () => {
    const logger = createRecordingLogger();
    const read = (): unknown =>
      readRow(RowSchema, { name: "a", data: '{"count":1}', extra: 1 }, "things", logger);
    expect(read).toThrow(StorageCorruptionError);
  });
});

describe("validateInput", () => {
  it("returns the validated value", () => {
    expect(validateInput(z.int(), 4, "number")).toBe(4);
  });

  it("throws StorageValidationError naming the subject", () => {
    expect(() => validateInput(z.int(), "4", "number")).toThrow(StorageValidationError);
    expect(() => validateInput(z.int(), "4", "number")).toThrow(/^Invalid number:/u);
  });
});

describe("JSON columns", () => {
  it("round-trips every kind of JSON value", () => {
    const values = [null, true, 0, "text", [1, "a", null], { nested: { list: [1, 2] } }];
    for (const value of values) {
      const parsed = jsonText(JsonValueSchema).parse(toJsonText(JsonValueSchema.parse(value)));
      expect(parsed).toEqual(value);
    }
  });

  it("JsonValueSchema rejects values JSON cannot hold", () => {
    expect(JsonValueSchema.safeParse(undefined).success).toBe(false);
    expect(JsonValueSchema.safeParse(() => 1).success).toBe(false);
    expect(JsonValueSchema.safeParse(Number.NaN).success).toBe(false);
  });
});

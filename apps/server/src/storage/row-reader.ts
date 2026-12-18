import { z } from "zod";

import { StorageCorruptionError, StorageValidationError } from "./errors.js";

/** What is logged when a corrupt row is found: where and what, never the content. */
export interface StorageLogContext {
  /** Table the row was read from. */
  readonly table: string;
  /** One entry per failing field (`path: message`), without values. */
  readonly problems: readonly string[];
}

/**
 * Logger storage needs. A pino logger satisfies it; tests pass one that
 * records. Records never contain row content (SE-08).
 */
export interface StorageLogger {
  /**
   * Logs a corrupt row at `error` level.
   *
   * @param context - Table and failing fields.
   * @param message - Fixed message text.
   */
  error(context: StorageLogContext, message: string): void;
}

/**
 * Lists the problems of a failed validation as `path: message`, without the
 * rejected values (SE-08).
 *
 * @param error - The failed validation.
 * @returns One entry per issue; `(row)` stands for the root.
 */
export function describeIssues(error: z.ZodError): readonly string[] {
  return error.issues.map((issue) => {
    const path = issue.path.map(String).join(".");
    return `${path.length === 0 ? "(row)" : path}: ${issue.message}`;
  });
}

/**
 * Validates a row read from the database. A row that does not satisfy
 * `schema` is logged and reported as corruption; it is never returned.
 *
 * @param schema - Schema of the row (strict, so unknown columns are rejected).
 * @param raw - The row as SQLite returned it.
 * @param table - Table the row was read from.
 * @param logger - Receives the corruption report.
 * @returns The validated row.
 * @throws {StorageCorruptionError} when the row does not satisfy `schema`.
 */
export function readRow<TOutput>(
  schema: z.ZodType<TOutput>,
  raw: unknown,
  table: string,
  logger: StorageLogger,
): TOutput {
  const result = schema.safeParse(raw);
  if (result.success) {
    return result.data;
  }
  const problems = describeIssues(result.error);
  logger.error({ table, problems }, "corrupt row in the database");
  throw new StorageCorruptionError(table, problems);
}

/**
 * Validates a value a caller wants to store.
 *
 * @param schema - Schema of the value.
 * @param value - The value to check.
 * @param subject - What is validated, used in the error message.
 * @returns The validated value.
 * @throws {StorageValidationError} when the value does not satisfy `schema`.
 */
export function validateInput<TOutput>(
  schema: z.ZodType<TOutput>,
  value: unknown,
  subject: string,
): TOutput {
  const result = schema.safeParse(value);
  if (result.success) {
    return result.data;
  }
  throw new StorageValidationError(subject, describeIssues(result.error));
}

/**
 * Schema of a JSON column: text that parses as JSON and then satisfies
 * `schema`. Text that is not JSON is an issue, so the whole row is validated
 * with one `safeParse`.
 *
 * @param schema - Schema of the parsed value.
 * @returns A schema from JSON text to the validated value.
 */
export function jsonText<TSchema extends z.ZodType>(
  schema: TSchema,
): z.ZodType<z.output<TSchema>, string> {
  return z
    .string()
    .transform((text, context): unknown => {
      try {
        const parsed: unknown = JSON.parse(text);
        return parsed;
      } catch {
        // Not JSON: report it as an issue of the column; the text is not echoed.
        context.issues.push({ code: "custom", message: "not valid JSON", input: text });
        return z.NEVER;
      }
    })
    .pipe(schema);
}

/**
 * Serialises a value that was already validated for a JSON column.
 *
 * @param value - The validated value.
 * @returns JSON text.
 */
export function toJsonText(value: unknown): string {
  return JSON.stringify(value);
}

/** Any JSON value; used for the JSON columns whose content the protocol does not define. */
export const JsonValueSchema = z.json();

/** A value that can be stored in a JSON column. */
export type JsonValue = z.infer<typeof JsonValueSchema>;

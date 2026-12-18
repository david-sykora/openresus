import { LicenseCheckError } from "./errors.js";

import type { z } from "zod";

function formatIssue(issue: z.core.$ZodIssue): string {
  const location = issue.path.map(String).join(".");
  return location.length === 0 ? issue.message : `${location}: ${issue.message}`;
}

/**
 * Parses JSON text and validates it with a Zod schema. Throws
 * `LicenseCheckError` (naming `source`) for invalid JSON or a schema mismatch.
 */
export function parseJsonWithSchema<TSchema extends z.ZodType>(
  source: string,
  text: string,
  schema: TSchema,
): z.output<TSchema> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error: unknown) {
    // Invalid JSON is a configuration error with a readable message (exit code 2).
    const detail = error instanceof Error ? error.message : String(error);
    throw new LicenseCheckError(`${source} is not valid JSON: ${detail}`);
  }
  const result = schema.safeParse(value);
  if (!result.success) {
    const issues = result.error.issues.map(formatIssue).join("; ");
    throw new LicenseCheckError(`${source} does not match its schema: ${issues}`);
  }
  return result.data;
}

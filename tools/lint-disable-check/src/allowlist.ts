import { z } from "zod";

import { LintDisableCheckError } from "./errors.js";

const entrySchema = z
  .object({
    file: z.string().min(1),
    rule: z.string().min(1),
    reason: z.string().min(1),
    count: z.number().int().positive().optional(),
  })
  .strict();

const allowlistSchema = z
  .object({
    $comment: z.string(),
    entries: z.array(entrySchema),
  })
  .strict();

/** An approved suppression: up to `count` comments for `rule` in `file`. */
export interface AllowlistEntry {
  readonly file: string;
  readonly rule: string;
  readonly reason: string;
  readonly count: number;
}

function formatIssue(issue: z.core.$ZodIssue): string {
  const location = issue.path.map(String).join(".");
  return location.length === 0 ? issue.message : `${location}: ${issue.message}`;
}

function parseJson(path: string, text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error: unknown) {
    // Invalid JSON is a configuration error with a readable message (exit code 2).
    const detail = error instanceof Error ? error.message : String(error);
    throw new LintDisableCheckError(`${path} is not valid JSON: ${detail}`);
  }
}

function rejectDuplicates(path: string, entries: readonly AllowlistEntry[]): void {
  const seen = new Set<string>();
  for (const entry of entries) {
    const key = JSON.stringify([entry.file, entry.rule]);
    if (seen.has(key)) {
      throw new LintDisableCheckError(
        `${path} has two entries for ${entry.file} and ${entry.rule}; merge them and use count`,
      );
    }
    seen.add(key);
  }
}

/**
 * Parses and validates the allowlist file content. Throws
 * `LintDisableCheckError` for invalid JSON, schema violations and duplicate
 * (file, rule) pairs.
 */
export function parseAllowlist(path: string, text: string): readonly AllowlistEntry[] {
  const result = allowlistSchema.safeParse(parseJson(path, text));
  if (!result.success) {
    const issues = result.error.issues.map(formatIssue).join("; ");
    throw new LintDisableCheckError(`${path} does not match the allowlist schema: ${issues}`);
  }
  const entries = result.data.entries.map((entry): AllowlistEntry => ({
    file: entry.file,
    rule: entry.rule,
    reason: entry.reason,
    count: entry.count ?? 1,
  }));
  rejectDuplicates(path, entries);
  return entries;
}

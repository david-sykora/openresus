import type { SessionLogger } from "./session-logger.js";
import type { z } from "zod";

/**
 * Validates a payload from the network with a protocol schema (TS-61, SE-01).
 * A payload that does not match is logged (source and the paths of the invalid
 * fields, never their values) and dropped.
 *
 * @param schema - Protocol schema of the payload.
 * @param raw - The unvalidated payload.
 * @param logger - Receives the entry for a dropped payload.
 * @param source - Name of the event or request the payload belongs to.
 * @returns The parsed payload, or `undefined` when it was dropped.
 */
export function parseOrDrop<TSchema extends z.ZodType>(
  schema: TSchema,
  raw: unknown,
  logger: SessionLogger,
  source: string,
): z.output<TSchema> | undefined {
  const result = schema.safeParse(raw);
  if (result.success) {
    return result.data;
  }
  logger.warn("Dropped an invalid payload", {
    source,
    invalidFields: result.error.issues.map((issue) => issue.path.join(".")).join(","),
  });
  return undefined;
}

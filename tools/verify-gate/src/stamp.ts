import { z } from "zod";

/** Format version of the stamp file; a stamp with another version is rejected as "old format". */
export const STAMP_VERSION = 1;

/** The commands a stamp must record as passed, in this order. */
export const REQUIRED_COMMAND_NAMES = ["verify", "e2e", "e2e:visual"] as const;

const OBJECT_ID_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/** Whether the text is a full git object id (SHA-1 or SHA-256). */
export function isObjectId(text: string): boolean {
  return OBJECT_ID_PATTERN.test(text);
}

const commandRecordSchema = z.object({
  name: z.string().min(1),
  command: z.string().min(1),
  exitCode: z.number().int(),
  durationMs: z.number().nonnegative(),
  logPath: z.string().min(1),
});

const stampSchema = z.object({
  version: z.literal(STAMP_VERSION),
  treeHash: z.string().regex(OBJECT_ID_PATTERN),
  commit: z.string().regex(OBJECT_ID_PATTERN),
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime(),
  commands: z.array(commandRecordSchema),
});

const versionProbeSchema = z.object({ version: z.unknown() });

/** The content of `<git common dir>/verify-gate/stamps/<tree hash>.json`. */
export type Stamp = z.infer<typeof stampSchema>;

/** Why a stamp does not count. */
export type StampProblem = "unreadable-stamp" | "old-format" | "failed-command";

/** Result of reading a stamp. */
export type StampVerdict = ValidStamp | InvalidStamp;

/** A stamp that counts. */
export interface ValidStamp {
  readonly kind: "valid";
  readonly stamp: Stamp;
}

/** A stamp that does not count, with the reason in words. */
export interface InvalidStamp {
  readonly kind: "invalid";
  readonly problem: StampProblem;
  readonly detail: string;
}

/**
 * Validates a stamp before it is written, and returns its JSON text.
 *
 * @throws {z.ZodError} When the stamp does not match the schema.
 */
export function serializeStamp(stamp: Stamp): string {
  return `${JSON.stringify(stampSchema.parse(stamp), null, 2)}\n`;
}

function invalid(problem: StampProblem, detail: string): InvalidStamp {
  return { kind: "invalid", problem, detail };
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (error: unknown) {
    // A stamp that is not JSON is reported as unreadable, not as a crash of the check.
    return error instanceof Error ? error : new Error("not JSON");
  }
}

function missingOrFailed(stamp: Stamp): readonly string[] {
  return REQUIRED_COMMAND_NAMES.filter((name) => {
    const record = stamp.commands.find((candidate) => candidate.name === name);
    return record?.exitCode !== 0;
  });
}

/**
 * Reads the text of the stamp file of `treeHash`: JSON, format version, schema, matching tree and
 * three passed commands.
 */
export function evaluateStamp(raw: string, treeHash: string): StampVerdict {
  const json = parseJson(raw);
  if (json instanceof Error) {
    return invalid("unreadable-stamp", `not valid JSON (${json.message})`);
  }
  const probe = versionProbeSchema.safeParse(json);
  if (!probe.success) {
    return invalid("unreadable-stamp", "not a JSON object");
  }
  if (probe.data.version !== STAMP_VERSION) {
    return invalid(
      "old-format",
      `stamp format ${String(probe.data.version)}, this tool writes ${String(STAMP_VERSION)}`,
    );
  }
  const parsed = stampSchema.safeParse(json);
  if (!parsed.success) {
    return invalid(
      "unreadable-stamp",
      parsed.error.issues.map((issue) => issue.message).join("; "),
    );
  }
  if (parsed.data.treeHash !== treeHash) {
    return invalid("unreadable-stamp", `records tree ${parsed.data.treeHash}`);
  }
  const bad = missingOrFailed(parsed.data);
  if (bad.length > 0) {
    return invalid("failed-command", `not recorded as passed: ${bad.join(", ")}`);
  }
  return { kind: "valid", stamp: parsed.data };
}

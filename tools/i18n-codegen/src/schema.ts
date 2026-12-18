import { z } from "zod";

import type { Problem } from "./problem.js";

/** A group of messages; a plural message is a group whose keys are plural categories. */
export interface CatalogueTree {
  readonly [key: string]: CatalogueNode;
}

/** A message text, or a group of messages. */
export type CatalogueNode = string | CatalogueTree;

function isPlainObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function describeKeyProblem(key: string): string | undefined {
  if (key.length === 0) {
    return "a key must not be empty";
  }
  if (key.includes(".")) {
    return 'a key must not contain "."';
  }
  if (key === "__proto__") {
    return 'a key must not be "__proto__"';
  }
  return undefined;
}

function describeNode(value: unknown): string {
  if (Array.isArray(value)) {
    return "an array";
  }
  return value === null ? "null" : `a ${typeof value}`;
}

interface WalkContext {
  readonly addIssue: (path: readonly string[], message: string) => void;
}

// Builds the typed tree while reporting every violation with its location, so
// translators see "a.b: expected a string or an object, got a number" instead
// of a generic union failure.
function toTree(
  object: Readonly<Record<string, unknown>>,
  path: readonly string[],
  context: WalkContext,
): CatalogueTree {
  const children: [string, CatalogueNode][] = [];
  for (const [key, child] of Object.entries(object)) {
    const keyProblem = describeKeyProblem(key);
    if (keyProblem !== undefined) {
      context.addIssue(path, keyProblem);
    } else {
      children.push([key, toNode(child, [...path, key], context)]);
    }
  }
  return Object.fromEntries(children);
}

function toNode(value: unknown, path: readonly string[], context: WalkContext): CatalogueNode {
  if (typeof value === "string") {
    return value;
  }
  if (isPlainObject(value)) {
    return toTree(value, path, context);
  }
  context.addIssue(path, `expected a string or an object, got ${describeNode(value)}`);
  return {};
}

const fileSchema = z.unknown().transform((value, context): CatalogueTree => {
  if (!isPlainObject(value)) {
    context.addIssue({ code: "custom", message: `expected an object, got ${describeNode(value)}` });
    return z.NEVER;
  }
  return toTree(value, [], {
    addIssue: (path, message): void => {
      context.addIssue({ code: "custom", message, path: [...path] });
    },
  });
});

/** A catalogue file that parsed and validated. */
export interface ValidCatalogueFile {
  readonly kind: "ok";
  readonly tree: CatalogueTree;
}

/** A catalogue file that cannot be used, with the reasons. */
export interface InvalidCatalogueFile {
  readonly kind: "invalid";
  readonly problems: readonly Problem[];
}

/** Outcome of parsing one catalogue file: the tree, or the problems that prevent it. */
export type ParsedCatalogueFile = ValidCatalogueFile | InvalidCatalogueFile;

function formatIssue(issue: z.core.$ZodIssue): string {
  const location = issue.path.map(String).join(".");
  return location.length === 0 ? issue.message : `${location}: ${issue.message}`;
}

interface JsonValue {
  readonly kind: "json";
  readonly value: unknown;
}

interface JsonSyntaxError {
  readonly kind: "syntax-error";
  readonly detail: string;
}

type JsonResult = JsonValue | JsonSyntaxError;

function parseJson(text: string): JsonResult {
  try {
    return { kind: "json", value: JSON.parse(text) };
  } catch (error: unknown) {
    // Invalid JSON is reported as a problem of this file, not as a crash.
    return { kind: "syntax-error", detail: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Parses and validates the text of a catalogue file (a JSON object of nested
 * objects of strings). Never throws; failures are returned as problems.
 */
export function parseCatalogueFile(path: string, text: string): ParsedCatalogueFile {
  const json = parseJson(text);
  if (json.kind === "syntax-error") {
    return { kind: "invalid", problems: [{ path, message: `is not valid JSON: ${json.detail}` }] };
  }
  const result = fileSchema.safeParse(json.value);
  if (!result.success) {
    const problems = result.error.issues.map((issue): Problem => ({
      path,
      message: `does not match the catalogue schema: ${formatIssue(issue)}`,
    }));
    return { kind: "invalid", problems };
  }
  return { kind: "ok", tree: result.data };
}

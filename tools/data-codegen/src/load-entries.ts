import { parseDocument } from "yaml";

import { describeIssues } from "@openresus/physiology/catalogue";

import type { SystemAccess } from "./system.js";
import type { ZodType } from "zod";

const YAML_SUFFIX = ".yaml";

/** The validated entries of a folder of YAML files, and what was wrong with the others. */
export interface LoadedEntries<TEntry> {
  /** Entries that passed the schema, in file name and list order. */
  readonly entries: readonly TEntry[];
  /** One text per problem, each starting with the file path. */
  readonly problems: readonly string[];
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function describeEntry(raw: unknown, index: number): string {
  const id = isRecord(raw) ? raw["id"] : undefined;
  return typeof id === "string"
    ? `entry ${String(index + 1)} (${id})`
    : `entry ${String(index + 1)}`;
}

/** A YAML list, or the reason the file cannot be read as one. */
type ParsedList = ListFound | ListProblem;

interface ListFound {
  readonly list: readonly unknown[];
}

interface ListProblem {
  readonly problem: string;
}

function firstLine(error: Error): string {
  return error.message.split("\n")[0] ?? "";
}

function parseYamlList(text: string, path: string): ParsedList {
  // `logLevel: silent` keeps the library from printing; errors and warnings (for
  // example an unknown tag) are collected from the document and reported as problems.
  const document = parseDocument(text, { strict: true, uniqueKeys: true, logLevel: "silent" });
  const [issue] = [...document.errors, ...document.warnings];
  if (issue !== undefined) {
    return { problem: `${path}: invalid YAML: ${firstLine(issue)}` };
  }
  const content: unknown = document.toJS();
  return Array.isArray(content)
    ? { list: content }
    : { problem: `${path}: the file must be a list of entries` };
}

function validateList<TEntry>(
  list: readonly unknown[],
  schema: ZodType<TEntry>,
  path: string,
): LoadedEntries<TEntry> {
  const entries: TEntry[] = [];
  const problems: string[] = [];
  list.forEach((raw, index) => {
    const result = schema.safeParse(raw);
    if (result.success) {
      entries.push(result.data);
    } else {
      const prefix = `${path}: ${describeEntry(raw, index)}`;
      problems.push(...describeIssues(result.error).map((line) => `${prefix}: ${line}`));
    }
  });
  return { entries, problems };
}

/**
 * Reads every `*.yaml` file of a folder (in file name order), parses it as a
 * list of entries and validates each entry with a schema.
 *
 * @param system - File system access.
 * @param directory - Repository-relative folder.
 * @param schema - Schema of one entry.
 * @returns The valid entries and the problems; a folder without YAML files is a problem.
 */
export function loadEntries<TEntry>(
  system: SystemAccess,
  directory: string,
  schema: ZodType<TEntry>,
): LoadedEntries<TEntry> {
  const files = system.listFiles(directory).filter((name) => name.endsWith(YAML_SUFFIX));
  if (files.length === 0) {
    return { entries: [], problems: [`${directory}: no ${YAML_SUFFIX} files found`] };
  }
  const entries: TEntry[] = [];
  const problems: string[] = [];
  for (const name of files) {
    const path = `${directory}/${name}`;
    const parsed = parseYamlList(system.readTextFile(path) ?? "", path);
    if ("problem" in parsed) {
      problems.push(parsed.problem);
    } else {
      const validated = validateList(parsed.list, schema, path);
      entries.push(...validated.entries);
      problems.push(...validated.problems);
    }
  }
  return { entries, problems };
}

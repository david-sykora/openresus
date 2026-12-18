import { parseDocument } from "yaml";

/** A YAML file read as one value, or the reason it cannot be read. */
export type ParsedDocument = DocumentFound | DocumentProblem;

/** The value of a YAML file. */
export interface DocumentFound {
  readonly value: unknown;
}

/** Why a YAML file cannot be read. */
export interface DocumentProblem {
  readonly problem: string;
}

function firstLine(error: Error): string {
  return error.message.split("\n")[0] ?? "";
}

/**
 * Parses a YAML file with the strict options of the repository: duplicate keys and unknown tags
 * are errors (the files are data, not code).
 *
 * @param text - The content of the file.
 * @param path - Repository-relative path, for the message.
 * @returns The value, or a problem that starts with the path.
 */
export function parseYamlDocument(text: string, path: string): ParsedDocument {
  const document = parseDocument(text, { strict: true, uniqueKeys: true, logLevel: "silent" });
  const [issue] = [...document.errors, ...document.warnings];
  return issue === undefined
    ? { value: document.toJS() }
    : { problem: `${path}: invalid YAML: ${firstLine(issue)}` };
}

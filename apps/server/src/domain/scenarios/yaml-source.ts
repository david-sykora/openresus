import { Composer, Lexer, LineCounter, Parser, isMap } from "yaml";

import type { ScenarioImportProblem } from "@openresus/protocol";
import { MAX_YAML_DEPTH, MAX_YAML_TOKENS } from "@openresus/scenario-engine";

import { firstStructureProblem } from "./yaml-structure.js";

import type { StructureCode } from "./yaml-structure.js";
import type { CST, Document, YAMLError } from "yaml";

export { MAX_YAML_DEPTH, MAX_YAML_TOKENS };

/** The text of a file read as one value. */
export interface YamlValue {
  readonly kind: "value";
  readonly value: unknown;
}

/** Why the text of a file cannot be read: a problem with the position of the error. */
export interface YamlProblem {
  readonly kind: "problem";
  readonly problem: ScenarioImportProblem;
}

/** The result of {@link readYamlSource}. */
export type YamlRead = YamlValue | YamlProblem;

/** Problems that do not come from the YAML library, as the `yamlCode` of the problem. */
type OwnYamlCode =
  | StructureCode
  | "EMPTY_DOCUMENT"
  | "MULTIPLE_DOCUMENTS"
  | "ROOT_NOT_MAP"
  | "TOO_MANY_TOKENS"
  | "TOO_DEEP"
  | "PARSE_FAILED";

/** A problem of the file before its position is turned into a line and a column. */
interface LocatedProblem {
  readonly code: OwnYamlCode | YAMLError["code"];
  /** The offset in the text, from 0. */
  readonly offset: number;
}

function problemAt(lines: LineCounter, { code, offset }: LocatedProblem): YamlProblem {
  const { line, col } = lines.linePos(offset);
  return {
    kind: "problem",
    problem: { code: "yaml", path: "", params: { yamlCode: code }, line, column: col },
  };
}

/** The syntax tokens of a text, or the limit it exceeds. */
type TokenRead = readonly CST.Token[] | LocatedProblem;

/**
 * Splits the text into the syntax tokens the composer needs and stops at the first limit it
 * exceeds, before any node exists.
 */
function readTokens(source: string, lines: LineCounter): TokenRead {
  const parser = new Parser(lines.addNewLine);
  const tokens: CST.Token[] = [];
  let count = 0;
  lines.addNewLine(0);
  for (const lexeme of new Lexer().lex(source)) {
    count += 1;
    if (count > MAX_YAML_TOKENS) {
      return { code: "TOO_MANY_TOKENS", offset: parser.offset };
    }
    const found = [...parser.next(lexeme)];
    tokens.push(...found);
    if (found.some((token) => token.type === "error")) {
      // The file is refused in any case; the rest could only add more errors.
      break;
    }
    if (parser.stack.length > MAX_YAML_DEPTH) {
      return { code: "TOO_DEEP", offset: parser.offset };
    }
  }
  return [...tokens, ...parser.end()];
}

/**
 * Runs a synchronous function without recording stack traces. The library builds one error object
 * for every fault it finds, up to 130 000 in a text of 256 KiB, and nearly all of that time goes
 * into stack traces nobody reads.
 */
function withoutStackTraces<TResult>(run: () => TResult): TResult {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 0;
  try {
    return run();
  } finally {
    Error.stackTraceLimit = limit;
  }
}

/** Composes the documents one by one, so the caller can stop at the second. */
function compose(tokens: readonly CST.Token[]): Generator<Document.Parsed, void> {
  const composer = new Composer({
    schema: "core",
    strict: true,
    // The check of the library takes quadratic time; `firstStructureProblem` replaces it.
    uniqueKeys: false,
    // Without this the library also reads `!!set`, `!!omap`, `!!binary` and other tags outside the
    // core schema.
    resolveKnownTags: false,
    stringKeys: true,
    logLevel: "silent",
  });
  return composer.compose(tokens);
}

/**
 * The first error of a document, else its first warning: an unknown tag is a warning of the
 * library and still a problem (SE-12).
 */
function firstProblem(document: Document.Parsed): LocatedProblem | undefined {
  const [error] = document.errors;
  const structure = firstStructureProblem(document);
  if (error !== undefined && (structure === undefined || error.pos[0] < structure.offset)) {
    return { code: error.code, offset: error.pos[0] };
  }
  const [warning] = document.warnings;
  return structure ?? (warning && { code: warning.code, offset: warning.pos[0] });
}

function readDocument(tokens: readonly CST.Token[]): LocatedProblem | Document.Parsed {
  const [document, second] = compose(tokens);
  if (document === undefined) {
    return { code: "EMPTY_DOCUMENT", offset: 0 };
  }
  if (second !== undefined) {
    return { code: "MULTIPLE_DOCUMENTS", offset: second.range[0] };
  }
  const problem = firstProblem(document);
  if (problem !== undefined) {
    return problem;
  }
  return isMap(document.contents)
    ? document
    : { code: "ROOT_NOT_MAP", offset: document.contents?.range[0] ?? 0 };
}

/**
 * Reads the text of a scenario file with the safe YAML loader (SI-02, SE-12): the core schema, no
 * other tags, text keys that are unique in their map, no aliases, at most {@link MAX_YAML_TOKENS}
 * tokens nested at most {@link MAX_YAML_DEPTH} deep; one document whose root is a map. The time is
 * linear in the length of the text. The error message of the library is never passed on (it can
 * quote the file); the problem has its code and the 1-based line and column.
 *
 * @param source - The text of the file.
 * @returns The value, or the problem that stops the import.
 */
export function readYamlSource(source: string): YamlRead {
  const lines = new LineCounter();
  try {
    const tokens = readTokens(source, lines);
    if ("code" in tokens) {
      return problemAt(lines, tokens);
    }
    const document = withoutStackTraces(() => readDocument(tokens));
    return "code" in document
      ? problemAt(lines, document)
      : { kind: "value", value: document.toJS() };
  } catch {
    // A text the library cannot handle at all is refused like any other YAML problem; the error
    // itself is not passed on.
    return problemAt(lines, { code: "PARSE_FAILED", offset: 0 });
  }
}

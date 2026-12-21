import { MAX_SCENARIO_IMPORT_BYTES } from "@openresus/protocol";
import type { ScenarioReferences } from "@openresus/scenario-engine";

import { reportFile } from "./report.js";

import type { ScenarioFileSource } from "./read-file.js";

/** Exit code: every file is valid (warnings are allowed). */
export const EXIT_VALID = 0;
/** Exit code: at least one file has problems. */
export const EXIT_INVALID = 1;
/** Exit code: no file was named, or a file is missing, unreadable or too large. */
export const EXIT_USAGE = 2;

/** What the command needs from the machine; the command itself writes and opens nothing else. */
export interface ScenarioCheckInput {
  /** The file names the author gave. */
  readonly files: readonly string[];
  /** The rhythm ids and vital names of the patient model. */
  readonly references: ScenarioReferences;
  /** Opens a file; rejects with an `Error` that says why it cannot be opened. */
  readonly openFile: (file: string) => Promise<ScenarioFileSource>;
  /** One line for the output of the command. */
  readonly writeOut: (line: string) => void;
  /** One line for the messages about the use of the command. */
  readonly writeError: (line: string) => void;
}

const USAGE = "usage: pnpm scenario:check <file.yaml>...";

/** The text of a file as the browser upload reads it: UTF-8, a byte order mark dropped. */
function decode(bytes: Uint8Array): string {
  return new TextDecoder("utf-8").decode(bytes);
}

async function readOrExplain(input: ScenarioCheckInput, file: string): Promise<string | undefined> {
  try {
    const source = await input.openFile(file);
    if (source.size > MAX_SCENARIO_IMPORT_BYTES) {
      input.writeError(
        `${file}: the file has ${String(source.size)} bytes; the import accepts at most ${String(MAX_SCENARIO_IMPORT_BYTES)} bytes (${String(MAX_SCENARIO_IMPORT_BYTES / 1024)} KiB)`,
      );
      return undefined;
    }
    return decode(new Uint8Array(await source.arrayBuffer()));
  } catch (error: unknown) {
    // The reason (a missing file, no permission, a folder) is the message of the Error; the
    // command says it and goes on with the next file.
    input.writeError(
      `${file}: cannot read the file: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    return undefined;
  }
}

async function checkOne(input: ScenarioCheckInput, file: string): Promise<number> {
  const text = await readOrExplain(input, file);
  if (text === undefined) {
    return EXIT_USAGE;
  }
  const report = reportFile(file, text, input.references);
  report.lines.forEach((line) => {
    input.writeOut(line);
  });
  return report.valid ? EXIT_VALID : EXIT_INVALID;
}

/**
 * Checks scenario files with exactly the rules of the import in the setup of a training. Writes
 * nothing to disk and opens no database.
 *
 * @param input - The files, the references of the patient model and where to write.
 * @returns 0 when every file is valid, 1 when a file has problems, 2 for no file, or a file that
 *   is missing, unreadable or over 256 KiB (2 wins when both happen).
 */
export async function runScenarioCheck(input: ScenarioCheckInput): Promise<number> {
  if (input.files.length === 0) {
    input.writeError(USAGE);
    return EXIT_USAGE;
  }
  const exits: number[] = [];
  for (const file of input.files) {
    // One file after the other, so the lines of the files stay in the order of the arguments.
    exits.push(await checkOne(input, file));
  }
  return Math.max(EXIT_VALID, ...exits);
}

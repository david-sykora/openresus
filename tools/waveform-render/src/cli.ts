import { findFigureListProblems } from "./figure-check.js";
import { figureSets } from "./figure-sets.js";
import { buildFigures, ASSET_DIRECTORY } from "./figures.js";
import { findGolden12Problems } from "./golden-12-check.js";
import { planGolden12Files } from "./golden-12.js";
import { findGoldenProblems } from "./golden-check.js";
import { planGoldenFiles } from "./golden.js";
import { encodePng } from "./png-encoder.js";

import type { SystemAccess } from "./system.js";

/** Process exit codes: 0 = done or clean, 1 = problems found, 2 = usage error. */
export type ExitCode = 0 | 1 | 2;

/** Formats JSON text with the repository's Prettier options. */
export type JsonFormatter = (source: string) => Promise<string>;

/** Inputs of one run of the command. */
export interface CliInput {
  readonly args: readonly string[];
  readonly system: SystemAccess;
  readonly format: JsonFormatter;
  readonly writeOut: (line: string) => void;
}

const USAGE =
  "Usage: waveform-render render|golden|golden-check|figures [<set>...]|twelve-lead --out <dir> --rhythm <id>... [--preset <id> ...]|bench";

function runRender(input: CliInput): ExitCode {
  for (const figure of buildFigures()) {
    const path = `${ASSET_DIRECTORY}/${figure.fileName}`;
    const bytes = encodePng(figure.image);
    input.system.writeFile(path, bytes);
    input.writeOut(`waveform-render: wrote ${path} (${String(bytes.length)} bytes)`);
  }
  return 0;
}

async function runGolden(input: CliInput): Promise<ExitCode> {
  for (const [path, json] of [...planGoldenFiles(), ...planGolden12Files()]) {
    input.system.writeFile(path, await input.format(json));
    input.writeOut(`waveform-render: wrote ${path}`);
  }
  return 0;
}

function runGoldenCheck(input: CliInput): ExitCode {
  const problems = [
    ...findGoldenProblems(input.system),
    ...findGolden12Problems(input.system),
    ...findFigureListProblems(input.system, figureSets()),
  ];
  for (const problem of problems) {
    input.writeOut(`waveform-render: ${problem}`);
  }
  if (problems.length > 0) {
    input.writeOut(`waveform-render: ${String(problems.length)} problem(s)`);
    return 1;
  }
  input.writeOut("waveform-render: golden files are current, figure folders are complete");
  return 0;
}

/**
 * Runs `render` (writes the PNG strips of `lead-ii`), `golden` (writes the golden files) or
 * `golden-check` (fails when a golden file is missing, no longer matches the generator or is
 * not planned, and when a figure folder lacks a planned file or holds one the figure table does
 * not plan; the pixels of the figures are compared by a test, not here) and returns the process
 * exit code. The other subcommands of the usage line are handled by `runAll`.
 *
 * @param input - Arguments and injected access.
 * @returns The exit code.
 */
export async function runCli(input: CliInput): Promise<ExitCode> {
  const [command, ...extra] = input.args;
  if (extra.length > 0) {
    input.writeOut(`waveform-render: ${USAGE}`);
    return 2;
  }
  if (command === "render") {
    return runRender(input);
  }
  if (command === "golden") {
    return runGolden(input);
  }
  if (command === "golden-check") {
    return runGoldenCheck(input);
  }
  input.writeOut(`waveform-render: ${USAGE}`);
  return 2;
}

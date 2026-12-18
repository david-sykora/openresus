import { findFigureListProblems } from "./figure-check.js";
import { figureSetName, figureSets } from "./figure-sets.js";
import { encodePng } from "./png-encoder.js";

import type { CliInput, ExitCode } from "./cli.js";
import type { FigureSet } from "./figure-sets.js";

function usage(sets: readonly FigureSet[]): string {
  return `waveform-render: Usage: waveform-render figures [<set>...] (sets: ${sets.map(figureSetName).join(", ")})`;
}

/**
 * Runs the command `figures`: it writes every figure of the table of `figure-sets.ts` (or, with
 * set names such as `twelve-lead-acs`, the figures of those sets) as PNG files, and then reports every
 * file in their folders that the table does not plan (it does not delete them).
 *
 * @param input - Arguments and injected access.
 * @returns The exit code (1 when a folder holds a file the table does not plan), or `undefined`
 *   when the command is not `figures`.
 */
export function runFiguresCli(input: CliInput): ExitCode | undefined {
  const [command, ...names] = input.args;
  if (command !== "figures") {
    return undefined;
  }
  const sets = figureSets();
  const known = new Set(sets.map(figureSetName));
  if (names.some((name) => !known.has(name))) {
    input.writeOut(usage(sets));
    return 2;
  }
  const chosen =
    names.length === 0 ? sets : sets.filter((set) => names.includes(figureSetName(set)));
  for (const set of chosen) {
    for (const figure of set.figures) {
      const path = `${set.directory}/${figure.fileName}`;
      const bytes = encodePng(figure.draw());
      input.system.writeFile(path, bytes);
      input.writeOut(`waveform-render: wrote ${path} (${String(bytes.length)} bytes)`);
    }
  }
  const extras = findFigureListProblems(input.system, chosen);
  for (const problem of extras) {
    input.writeOut(`waveform-render: ${problem}`);
  }
  return extras.length > 0 ? 1 : 0;
}

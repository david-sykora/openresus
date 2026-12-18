import { execFileSync } from "node:child_process";
import process from "node:process";

import { format, resolveConfig } from "prettier";

import { runAll } from "./run-all.js";
import { createSystemAccess } from "./system.js";

import type { CliInput } from "./cli.js";

const repositoryRoot = execFileSync("git", ["rev-parse", "--show-toplevel"])
  .toString("utf8")
  .trim();

// The golden files are formatted here with the options the repository uses, so
// `prettier --check` accepts them without an ignore entry.
const prettierOptions =
  (await resolveConfig(`${repositoryRoot}/package.json`, { editorconfig: true })) ?? {};

const input: CliInput = {
  args: process.argv.slice(2),
  system: createSystemAccess(repositoryRoot),
  format: (source: string): Promise<string> =>
    format(source, { ...prettierOptions, parser: "json" }),
  writeOut: (line: string): void => {
    process.stdout.write(`${line}\n`);
  },
};

process.exitCode = await runAll(input);

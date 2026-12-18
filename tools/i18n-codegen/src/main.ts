import { execFileSync } from "node:child_process";
import process from "node:process";

import { format, resolveConfig } from "prettier";

import { runCli } from "./cli.js";
import { ENTRY_PLAN } from "./entry-plan.js";
import { KEY_USAGE_PLAN } from "./key-usage-plan.js";
import { createSystemAccess } from "./system.js";

import type { CliInput } from "./cli.js";

const repositoryRoot = execFileSync("git", ["rev-parse", "--show-toplevel"])
  .toString("utf8")
  .trim();

// The generated files are excluded from `prettier --check` through .prettierignore,
// so they are formatted here with the same options the repository uses.
const prettierOptions =
  (await resolveConfig(`${repositoryRoot}/package.json`, { editorconfig: true })) ?? {};

const input: CliInput = {
  args: process.argv.slice(2),
  entryPlan: ENTRY_PLAN,
  keyUsage: KEY_USAGE_PLAN,
  system: createSystemAccess(repositoryRoot),
  format: (source: string): Promise<string> =>
    format(source, { ...prettierOptions, parser: "typescript" }),
  writeOut: (line: string): void => {
    process.stdout.write(`${line}\n`);
  },
};

process.exitCode = await runCli(input);

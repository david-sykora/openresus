import { execFileSync } from "node:child_process";
import process from "node:process";

import { runCli } from "./cli.js";
import { createCheckSystem } from "./system.js";

const repositoryRoot = execFileSync("git", ["rev-parse", "--show-toplevel"])
  .toString("utf8")
  .trim();

process.exitCode = runCli({
  args: process.argv.slice(2),
  system: createCheckSystem(repositoryRoot),
  writeOut: (line: string): void => {
    process.stdout.write(`${line}\n`);
  },
});

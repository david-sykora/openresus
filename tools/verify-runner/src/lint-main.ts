import { spawn } from "node:child_process";
import { availableParallelism, totalmem } from "node:os";
import process from "node:process";

import { EXIT_CONFIGURATION } from "./cli.js";
import {
  LINT_THREADS_VARIABLE,
  LintThreadsError,
  lintCommand,
  resolveLintThreads,
  usableMemoryBytes,
} from "./lint-threads.js";

/**
 * `pnpm lint`: ESLint on as many threads as the machine's memory holds (`LINT_THREADS` overrides),
 * with a heap limit that does not depend on the caller's `NODE_OPTIONS`.
 * The rules, the files and the output are those of a plain `eslint . --max-warnings 0`.
 */
function main(): void {
  let threads: number;
  try {
    threads = resolveLintThreads({
      env: process.env,
      availableParallelism: availableParallelism(),
      memoryBytes: usableMemoryBytes(totalmem(), process.constrainedMemory()),
    });
  } catch (error: unknown) {
    // An invalid LINT_THREADS stops the lint before ESLint starts, like an invalid VERIFY_JOBS.
    if (error instanceof LintThreadsError) {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = EXIT_CONFIGURATION;
      return;
    }
    throw error;
  }
  const command = lintCommand(process.execPath, threads, process.env["NODE_OPTIONS"]);
  process.stdout.write(`lint: ${String(threads)} thread(s) (${LINT_THREADS_VARIABLE} overrides)\n`);
  const child = spawn(command.program, [...command.args], { stdio: "inherit" });
  child.once("error", (error: Error) => {
    process.stderr.write(`lint: could not start ESLint: ${error.message}\n`);
    process.exitCode = EXIT_CONFIGURATION;
  });
  child.once("close", (code: number | null) => {
    process.exitCode = code ?? 1;
  });
}

main();

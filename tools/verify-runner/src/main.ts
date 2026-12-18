import { availableParallelism, totalmem } from "node:os";
import process from "node:process";

import { verifyMain } from "./cli.js";
import { usableMemoryBytes } from "./lint-threads.js";
import { runCommand } from "./process-runner.js";

process.exitCode = await verifyMain({
  env: process.env,
  availableParallelism: availableParallelism(),
  memoryBytes: usableMemoryBytes(totalmem(), process.constrainedMemory()),
  runProcess: (check) => runCommand("pnpm", check.pnpmArguments),
  now: (): number => performance.now(),
  write: (text: string): void => {
    process.stdout.write(text);
  },
  writeError: (text: string): void => {
    process.stderr.write(text);
  },
});

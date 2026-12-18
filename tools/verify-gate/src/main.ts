import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import process from "node:process";
import { promisify } from "node:util";

import { gateMain } from "./cli.js";
import { createGitPort } from "./git-system.js";
import { runPnpm } from "./process-runner.js";
import { createStampStore } from "./store-system.js";

import type { ExecGit } from "./git-system.js";

const execFileAsync = promisify(execFile);
const MAX_GIT_OUTPUT_BYTES = 64 * 1024 * 1024;
const EXIT_INTERRUPTED = 130;

const exec: ExecGit = async (args) => {
  const { stdout } = await execFileAsync("git", [...args], { maxBuffer: MAX_GIT_OUTPUT_BYTES });
  return stdout;
};

const root = (await exec(["rev-parse", "--show-toplevel"])).trim();
process.chdir(root);

const controller = new AbortController();
for (const signalName of ["SIGINT", "SIGTERM"] as const) {
  // `on`, not `once`: a second Ctrl-C must not kill the gate and leave the process groups behind.
  process.on(signalName, () => {
    controller.abort();
  });
}

const git = createGitPort(exec);
const commonDir = await git.commonDir();
const store = createStampStore(
  {
    makeDirectory: async (path) => {
      await mkdir(path, { recursive: true });
    },
    writeFile: (path, content) => writeFile(path, content, "utf8"),
    renameFile: rename,
    readFile: (path) => readFile(path, "utf8"),
  },
  root,
  commonDir,
  () => `${String(process.pid)}-${randomUUID()}`,
);
const write = (text: string): void => {
  process.stdout.write(text);
};
const writeError = (text: string): void => {
  process.stderr.write(text);
};

const exitCode = await gateMain(process.argv.slice(2), {
  gate: {
    git,
    store,
    runCommand: runPnpm,
    clock: { nowMs: (): number => Date.now() },
    write,
    signal: controller.signal,
    runId: `${String(process.pid)}-${String(Date.now())}`,
  },
  check: { git, store, write, writeError },
});
process.exitCode = controller.signal.aborted ? EXIT_INTERRUPTED : exitCode;

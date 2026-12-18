import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { runPnpm } from "./process-runner.js";

import type { StopTimings } from "./process-runner.js";

const SCRATCH = join(process.cwd(), "test-results", "verify-gate-process-runner");
const FAST_STOP: StopTimings = { graceMs: 300, giveUpMs: 300 };
const POLL_MS = 25;
const WAIT_LIMIT_MS = 15_000;

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function waitFor(condition: () => Promise<boolean> | boolean): Promise<void> {
  const deadline = Date.now() + WAIT_LIMIT_MS;
  while (!(await condition())) {
    if (Date.now() > deadline) {
      throw new Error("timed out waiting for a condition of the test");
    }
    await pause(POLL_MS);
  }
}

async function fileText(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch {
    // The file is not there yet: the test polls until the process has written it.
    return undefined;
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    // ESRCH: no such process any more, which is what the tests wait for.
    return false;
  }
}

/** A program (node `-e` text) that writes a ready file with its own pid and the grandchild's pid. */
function treeProgram(readyFile: string, ignoreTerm: boolean): readonly string[] {
  const grandchild = `${ignoreTerm ? "process.on('SIGTERM',()=>{});" : ""}setInterval(()=>{},1000)`;
  const parent = [
    "const {spawn}=require('node:child_process');",
    `const child=spawn(process.execPath,['-e',${JSON.stringify(grandchild)}],{stdio:'ignore'});`,
    ignoreTerm ? "process.on('SIGTERM',()=>{});" : "",
    `require('node:fs').writeFileSync(${JSON.stringify(readyFile)},String(child.pid));`,
    "setInterval(()=>{},1000);",
  ].join("");
  return ["exec", "node", "-e", parent];
}

beforeAll(async () => {
  await mkdir(SCRATCH, { recursive: true });
});

afterAll(async () => {
  await rm(SCRATCH, { recursive: true, force: true });
});

describe("process runner", () => {
  it("collects the output and the exit code of a pnpm script", async () => {
    const outcome = await runPnpm(
      {
        name: "node",
        pnpmArguments: ["exec", "node", "-e", "process.stdout.write('hi'); process.exit(3)"],
      },
      new AbortController().signal,
    );
    expect(outcome.exitCode).toBe(3);
    expect(outcome.output).toContain("hi");
    expect(outcome.stopped).toBe(false);
  });

  it("adds the environment of the command to the process", async () => {
    const outcome = await runPnpm(
      {
        name: "node",
        pnpmArguments: ["exec", "node", "-e", "process.stdout.write(process.env.GATE_TEST ?? '')"],
        environment: { GATE_TEST: "from-the-command" },
      },
      new AbortController().signal,
    );
    expect(outcome.output).toContain("from-the-command");
  });
});

describe("stopping a command", () => {
  it("a signal that is already aborted starts nothing and reports a stopped command", async () => {
    const controller = new AbortController();
    controller.abort();
    const outcome = await runPnpm(
      { name: "node", pnpmArguments: ["exec", "node", "-e", "process.exit(0)"] },
      controller.signal,
      FAST_STOP,
    );
    expect(outcome.stopped).toBe(true);
  });

  it("stops the whole process tree, not only pnpm, and keeps the output so far", async () => {
    const readyFile = join(SCRATCH, "tree-ready.txt");
    const controller = new AbortController();
    const pending = runPnpm(
      { name: "node", pnpmArguments: treeProgram(readyFile, false) },
      controller.signal,
      FAST_STOP,
    );
    await waitFor(async () => (await fileText(readyFile)) !== undefined);
    const grandchild = Number(await fileText(readyFile));
    expect(alive(grandchild)).toBe(true);
    controller.abort();
    const outcome = await pending;
    expect(outcome.stopped).toBe(true);
    expect(outcome.output).toContain("stopped by");
    await waitFor(() => !alive(grandchild));
  });

  it("kills a tree that ignores the termination signal after the grace period", async () => {
    const readyFile = join(SCRATCH, "stubborn-ready.txt");
    const controller = new AbortController();
    const pending = runPnpm(
      { name: "node", pnpmArguments: treeProgram(readyFile, true) },
      controller.signal,
      FAST_STOP,
    );
    await waitFor(async () => (await fileText(readyFile)) !== undefined);
    const grandchild = Number(await fileText(readyFile));
    // The grandchild installs its signal handler a moment after it started.
    await pause(400);
    controller.abort();
    const outcome = await pending;
    expect(outcome.stopped).toBe(true);
    await waitFor(() => !alive(grandchild));
  });

  it("runs the cleanup command of a stopped command after the tree has ended", async () => {
    const marker = join(SCRATCH, "cleanup-marker.txt");
    const controller = new AbortController();
    const pending = runPnpm(
      {
        name: "node",
        pnpmArguments: ["exec", "node", "-e", "setInterval(()=>{},1000)"],
        stopCleanup: [
          "node",
          "-e",
          "require('node:fs').writeFileSync(process.argv[1], 'done')",
          marker,
        ],
      },
      controller.signal,
      FAST_STOP,
    );
    await pause(300);
    controller.abort();
    const outcome = await pending;
    expect(outcome.stopped).toBe(true);
    expect(await fileText(marker)).toBe("done");
  });

  it("does not run the cleanup command of a command that ended on its own", async () => {
    const marker = join(SCRATCH, "no-cleanup-marker.txt");
    await writeFile(marker, "untouched");
    const outcome = await runPnpm(
      {
        name: "node",
        pnpmArguments: ["exec", "node", "-e", "process.exit(0)"],
        stopCleanup: ["node", "-e", "require('node:fs').unlinkSync(process.argv[1])", marker],
      },
      new AbortController().signal,
      FAST_STOP,
    );
    expect(outcome.stopped).toBe(false);
    expect(await fileText(marker)).toBe("untouched");
  });

  it("a cleanup program that is missing does not fail the stop", async () => {
    const controller = new AbortController();
    const pending = runPnpm(
      {
        name: "node",
        pnpmArguments: ["exec", "node", "-e", "setInterval(()=>{},1000)"],
        stopCleanup: ["openresus-no-such-program"],
      },
      controller.signal,
      FAST_STOP,
    );
    await pause(300);
    controller.abort();
    expect((await pending).stopped).toBe(true);
  });

  it("gives up on output pipes held by a process outside the group and still reports", async () => {
    const pidFile = join(SCRATCH, "escaped-pid.txt");
    const escaped = [
      "const {spawn}=require('node:child_process');",
      "const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{detached:true,stdio:'inherit'});",
      `require('node:fs').writeFileSync(${JSON.stringify(pidFile)},String(child.pid));`,
      "setInterval(()=>{},1000);",
    ].join("");
    const controller = new AbortController();
    const pending = runPnpm(
      { name: "node", pnpmArguments: ["exec", "node", "-e", escaped] },
      controller.signal,
      FAST_STOP,
    );
    await waitFor(async () => (await fileText(pidFile)) !== undefined);
    const stray = Number(await fileText(pidFile));
    try {
      controller.abort();
      const outcome = await pending;
      expect(outcome.stopped).toBe(true);
    } finally {
      process.kill(stray, "SIGKILL");
    }
  });
});

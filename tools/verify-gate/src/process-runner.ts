import { execFile, spawn } from "node:child_process";
import process from "node:process";
import { promisify } from "node:util";

import type { GateCommand, ProcessOutcome } from "./ports.js";
import type { ChildProcess } from "node:child_process";

const execFileAsync = promisify(execFile);

/** How long a stopped process tree gets to end on its own before it is killed. */
export interface StopTimings {
  /** Milliseconds between the termination signal and the kill signal. */
  readonly graceMs: number;
  /** Milliseconds after the kill signal at which the runner stops waiting for the output pipes. */
  readonly giveUpMs: number;
}

/** A few seconds are enough for Playwright to close its workers and servers. */
export const DEFAULT_STOP_TIMINGS: StopTimings = { graceMs: 5000, giveUpMs: 3000 };

/** Exit code recorded for a command that was stopped before it started. */
const EXIT_NOT_STARTED = 1;

interface CloseInfo {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
}

function isNoSuchProcess(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ESRCH";
}

/** Sends a signal to the whole process group of a detached child (pnpm and everything it started). */
function signalGroup(groupId: number, signalName: NodeJS.Signals): void {
  try {
    process.kill(-groupId, signalName);
  } catch (error: unknown) {
    // The group has already ended (ESRCH): there is nothing left to signal. Anything else is real.
    if (!isNoSuchProcess(error)) {
      throw error;
    }
  }
}

async function runStopCleanup(cleanup: readonly string[] | undefined): Promise<void> {
  const [program, ...args] = cleanup ?? [];
  if (program === undefined) {
    return;
  }
  try {
    await execFileAsync(program, args);
  } catch {
    // The thing to remove is already gone, or the program is missing (no Docker on this machine):
    // either way nothing of this run is left to remove, and the stop must still report.
  }
}

interface StopState {
  stopped: boolean;
  readonly timers: NodeJS.Timeout[];
}

/**
 * The stop sequence: SIGTERM to the group at once, SIGKILL after the grace period and, if the output
 * pipes are still held by a process outside the group, `giveUp` after `giveUpMs` more.
 */
function stopTree(
  child: ChildProcess,
  state: StopState,
  timings: StopTimings,
  giveUp: (info: CloseInfo) => void,
): void {
  state.stopped = true;
  const groupId = child.pid;
  if (groupId === undefined) {
    return;
  }
  signalGroup(groupId, "SIGTERM");
  const kill = (): void => {
    signalGroup(groupId, "SIGKILL");
    state.timers.push(
      setTimeout(() => {
        // Something outside the group still holds the output pipes: report what we have.
        child.stdout?.destroy();
        child.stderr?.destroy();
        giveUp({ code: null, signal: "SIGKILL" });
      }, timings.giveUpMs),
    );
  };
  state.timers.push(setTimeout(kill, timings.graceMs));
}

/**
 * Runs `pnpm <arguments>` to its end and collects what it prints, standard output and error in the
 * order they arrive. Colours are off, so the logs are plain text.
 *
 * The process starts in its own process group. When `signal` aborts, the whole group (pnpm, the
 * test runner, its workers, servers, a Docker client) gets SIGTERM, then SIGKILL after
 * `timings.graceMs`; the optional `stopCleanup` command of the gate command runs after the tree has
 * ended.
 *
 * @returns The exit code (1 when a signal ended the process), the output and whether it was stopped.
 * @throws {Error} When the process cannot be started.
 */
export async function runPnpm(
  command: GateCommand,
  signal: AbortSignal,
  timings: StopTimings = DEFAULT_STOP_TIMINGS,
): Promise<ProcessOutcome> {
  if (signal.aborted) {
    return { exitCode: EXIT_NOT_STARTED, output: "stopped before it started\n", stopped: true };
  }
  const child = spawn("pnpm", [...command.pnpmArguments], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, FORCE_COLOR: "0", ...command.environment },
    detached: true,
  });
  const chunks: Buffer[] = [];
  child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
  child.stderr.on("data", (chunk: Buffer) => chunks.push(chunk));
  const closed = new Promise<CloseInfo>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code: number | null, closeSignal: NodeJS.Signals | null) => {
      resolve({ code, signal: closeSignal });
    });
  });
  let giveUp: (info: CloseInfo) => void = () => undefined;
  const gaveUp = new Promise<CloseInfo>((resolve) => {
    giveUp = resolve;
  });
  const state: StopState = { stopped: false, timers: [] };
  const stop = (): void => {
    stopTree(child, state, timings, giveUp);
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    const info = await Promise.race([closed, gaveUp]);
    if (state.stopped) {
      // The leader has ended; a straggler of the group that no longer holds the pipes dies here.
      if (child.pid !== undefined) {
        signalGroup(child.pid, "SIGKILL");
      }
      await runStopCleanup(command.stopCleanup);
    }
    const output = Buffer.concat(chunks).toString("utf8");
    return {
      exitCode: info.code ?? 1,
      output: info.signal === null ? output : `${output}\nstopped by ${info.signal}\n`,
      stopped: state.stopped,
    };
  } finally {
    signal.removeEventListener("abort", stop);
    for (const timer of state.timers) {
      clearTimeout(timer);
    }
  }
}

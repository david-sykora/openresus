import { spawn } from "node:child_process";
import process from "node:process";

import { findReadyMessage } from "../../tools/e2e-config/src/index.js";

import type { ChildProcess } from "node:child_process";
import type { ZodType } from "zod";

/** Output a failure report keeps from a server process: the end of it. */
const KEPT_OUTPUT_CHARS = 8_000;

/** Time a server gets to stop and delete its temporary database before it is killed. */
const SHUTDOWN_TIMEOUT_MS = 5_000;

/** Interval between two tries to reach a health URL. */
const HEALTH_POLL_MS = 100;

/** A server process of the end-to-end setup, started with an IPC channel so it ends with this process. */
export class ServerProcess {
  private readonly child: ChildProcess;
  private readonly label: string;
  private output = "";
  private readonly exit: Promise<void>;

  private constructor(child: ChildProcess, label: string) {
    this.child = child;
    this.label = label;
    this.exit = new Promise<void>((resolve) => {
      child.once("exit", () => {
        resolve();
      });
    });
    const collect = (chunk: Buffer): void => {
      this.output = (this.output + chunk.toString("utf8")).slice(-KEPT_OUTPUT_CHARS);
    };
    child.stdout?.on("data", collect);
    child.stderr?.on("data", collect);
  }

  /**
   * Starts `script` with `tsx` in the repository.
   *
   * @param label - Name of the server in failure messages.
   * @param script - Path of the TypeScript file to run, relative to `cwd`.
   */
  public static start(
    label: string,
    script: string,
    cwd: string,
    environment: Readonly<Record<string, string>>,
  ): ServerProcess {
    const child = spawn(process.execPath, ["--import", "tsx", script], {
      cwd,
      env: { ...process.env, ...environment },
      // IPC: the child stops when this process ends, however it ends.
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
    return new ServerProcess(child, label);
  }

  /**
   * Waits for the ready line of the server.
   *
   * @throws {Error} When the process ends first or does not report within the time; the message names the server and quotes its output.
   */
  public waitForReady<TMessage>(schema: ZodType<TMessage>, timeoutMs: number): Promise<TMessage> {
    return new Promise<TMessage>((resolve, reject) => {
      const fail = (reason: string): void => {
        clearInterval(poll);
        clearTimeout(timer);
        reject(new Error(`${this.label} ${reason}.\n${this.output}`));
      };
      const poll = setInterval(() => {
        const message = findReadyMessage(this.output, schema);
        if (message !== undefined) {
          clearInterval(poll);
          clearTimeout(timer);
          resolve(message);
        }
      }, HEALTH_POLL_MS);
      const timer = setTimeout(() => {
        fail(`did not start within ${String(timeoutMs)} ms`);
      }, timeoutMs);
      void this.exit.then(() => {
        fail("ended before it was ready");
      });
    });
  }

  /** Stops the process with SIGTERM and waits for its shutdown; kills it when that takes too long. */
  public async stop(): Promise<void> {
    if (this.child.exitCode !== null || this.child.signalCode !== null) {
      return;
    }
    this.child.kill("SIGTERM");
    const killer = setTimeout(() => {
      this.child.kill("SIGKILL");
    }, SHUTDOWN_TIMEOUT_MS);
    try {
      await this.exit;
    } finally {
      clearTimeout(killer);
    }
  }
}

/**
 * Waits until a URL answers with a success status.
 *
 * @throws {Error} When it does not within the time; the message names the server.
 */
export async function waitForHealth(label: string, url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastProblem = "no answer";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
      lastProblem = `status ${String(response.status)}`;
    } catch (error: unknown) {
      // The server is not accepting connections yet; try again until the deadline.
      lastProblem = error instanceof Error ? error.message : String(error);
    }
    await new Promise<void>((resolve) => {
      setTimeout(resolve, HEALTH_POLL_MS);
    });
  }
  throw new Error(
    `${label} did not answer ${url} within ${String(timeoutMs)} ms (${lastProblem}).`,
  );
}

import { spawn } from "node:child_process";
import process from "node:process";

import type { ProcessOutcome } from "./runner.js";

/**
 * Runs a command to its end and collects what it prints, standard output and error in the order
 * they arrive. Colours are off, so the blocks of the report are plain text.
 *
 * @returns The exit code (1 when the process was stopped by a signal) and the output.
 * @throws {Error} When the process cannot be started.
 */
export function runCommand(command: string, args: readonly string[]): Promise<ProcessOutcome> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, [...args], {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, FORCE_COLOR: "0" },
    });
    const chunks: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.once("error", reject);
    child.once("close", (code: number | null, signal: NodeJS.Signals | null) => {
      const output = Buffer.concat(chunks).toString("utf8");
      resolve({
        exitCode: code ?? 1,
        output: signal === null ? output : `${output}\nstopped by ${signal}\n`,
      });
    });
  });
}

import process from "node:process";

import { describe, expect, it } from "vitest";

import { runCommand } from "./process-runner.js";

describe("process runner", () => {
  it("collects standard output and error and the exit code", async () => {
    const outcome = await runCommand(process.execPath, [
      "-e",
      "process.stdout.write('out'); process.stderr.write('err'); process.exit(3)",
    ]);
    expect(outcome.exitCode).toBe(3);
    expect(outcome.output).toContain("out");
    expect(outcome.output).toContain("err");
  });

  it("reports exit code 0 for a command that passes", async () => {
    const outcome = await runCommand(process.execPath, ["-e", ""]);
    expect(outcome.exitCode).toBe(0);
  });

  it("reports a command stopped by a signal as a failure", async () => {
    const outcome = await runCommand(process.execPath, [
      "-e",
      "process.kill(process.pid, 'SIGKILL')",
    ]);
    expect(outcome.exitCode).toBe(1);
    expect(outcome.output).toContain("SIGKILL");
  });

  it("rejects when the command does not exist", async () => {
    await expect(runCommand("openresus-no-such-command", [])).rejects.toThrow();
  });
});

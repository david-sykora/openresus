import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";
import { createSystemAccess } from "./system.js";

const REPOSITORY_ROOT = fileURLToPath(new URL("../../..", import.meta.url));

/** Tests that start processes or scan the whole repository can be slow on a loaded machine with coverage (vitest default: 5 s). */
const PROCESS_TIMEOUT_MS = 60_000;

describe("lint-disable check on this repository", { timeout: PROCESS_TIMEOUT_MS }, () => {
  it("passes in process with real git and file system access", () => {
    const output: string[] = [];
    const code = runCli({
      args: [],
      system: createSystemAccess(REPOSITORY_ROOT),
      writeOut: (line: string): void => {
        output.push(line);
      },
    });
    expect(output.filter((line) => !line.startsWith("lint-disable-check: clean"))).toEqual([]);
    expect(code).toBe(0);
  });

  it("runs as a command and exits 0 on this repository", () => {
    const stdout = execFileSync(
      process.execPath,
      ["--import", "tsx", "tools/lint-disable-check/src/main.ts"],
      { cwd: REPOSITORY_ROOT },
    ).toString("utf8");
    expect(stdout).toMatch(/^lint-disable-check: clean \(/);
  });
});

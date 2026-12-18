import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";
import { createSystemAccess } from "./system.js";

const REPOSITORY_ROOT = fileURLToPath(new URL("../../..", import.meta.url));

/** Tests that start other processes can be slow on a loaded machine (vitest default: 5 s). */
const PROCESS_TIMEOUT_MS = 60_000;

describe("playwright-image-check on this repository", { timeout: PROCESS_TIMEOUT_MS }, () => {
  it("finds the image and the pin of this repository in agreement", () => {
    const output: string[] = [];
    const code = runCli({
      args: [],
      system: createSystemAccess(REPOSITORY_ROOT),
      writeOut: (line: string): void => {
        output.push(line);
      },
    });
    expect(output).toEqual([expect.stringMatching(/^playwright-image-check: image and /)]);
    expect(code).toBe(0);
  });

  it("runs as a command and exits 0 on this repository", () => {
    const stdout = execFileSync(
      process.execPath,
      ["--import", "tsx", "tools/playwright-image-check/src/main.ts"],
      { cwd: REPOSITORY_ROOT },
    ).toString("utf8");
    expect(stdout).toMatch(/^playwright-image-check: image and @playwright\/test agree on /);
  });
});

import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";
import {
  MATCHING_PACKAGE,
  MATCHING_WORKFLOW,
  packageWithPlaywright,
  workflowWithImage,
} from "./fixtures.test-support.js";

import type { SystemAccess } from "./system.js";

const WORKFLOW = ".github/workflows/ci.yml";
const PACKAGE = "package.json";

function fakeSystem(files: ReadonlyMap<string, string>): SystemAccess {
  return { readTextFile: (path: string): string | undefined => files.get(path) };
}

interface RunResult {
  readonly code: number;
  readonly output: readonly string[];
}

function run(files: ReadonlyMap<string, string>, args: readonly string[] = []): RunResult {
  const output: string[] = [];
  const code = runCli({
    args,
    system: fakeSystem(files),
    writeOut: (line: string): void => {
      output.push(line);
    },
  });
  return { code, output };
}

describe("runCli", () => {
  it("exits 0 and names the version when the image and the pin match", () => {
    const files = new Map([
      [WORKFLOW, MATCHING_WORKFLOW],
      [PACKAGE, MATCHING_PACKAGE],
    ]);
    expect(run(files)).toEqual({
      code: 0,
      output: ["playwright-image-check: image and @playwright/test agree on 1.64.0"],
    });
  });

  it("exits 1 on a deliberately mismatched fixture and says how to fix it", () => {
    const files = new Map([
      [WORKFLOW, workflowWithImage("mcr.microsoft.com/playwright:v1.60.0-noble")],
      [PACKAGE, packageWithPlaywright("1.64.0")],
    ]);
    const { code, output } = run(files);
    expect(code).toBe(1);
    expect(output).toEqual([
      "playwright-image-check: the Playwright image in .github/workflows/ci.yml is v1.60.0 but package.json pins @playwright/test 1.64.0; change the image tag and the pin in the same commit",
    ]);
  });

  it("exits 1 when the workflow has no image line", () => {
    const files = new Map([
      [WORKFLOW, "jobs:\n  verify:\n    runs-on: ubuntu-latest\n"],
      [PACKAGE, MATCHING_PACKAGE],
    ]);
    const { code, output } = run(files);
    expect(code).toBe(1);
    expect(output[0]).toContain(
      'no "image: mcr.microsoft.com/playwright:v<version>-<variant>" line found',
    );
  });

  it("exits 1 when the pin is a range", () => {
    const files = new Map([
      [WORKFLOW, MATCHING_WORKFLOW],
      [PACKAGE, packageWithPlaywright("^1.64.0")],
    ]);
    expect(run(files).code).toBe(1);
  });

  it("exits 1 and names the file when a file cannot be read", () => {
    expect(run(new Map([[PACKAGE, MATCHING_PACKAGE]]))).toEqual({
      code: 1,
      output: ["playwright-image-check: cannot read .github/workflows/ci.yml"],
    });
    expect(run(new Map([[WORKFLOW, MATCHING_WORKFLOW]])).output).toEqual([
      "playwright-image-check: cannot read package.json",
    ]);
  });

  it("exits 2 for arguments", () => {
    const files = new Map([
      [WORKFLOW, MATCHING_WORKFLOW],
      [PACKAGE, MATCHING_PACKAGE],
    ]);
    const { code, output } = run(files, ["--fix"]);
    expect(code).toBe(2);
    expect(output[0]).toContain("Usage: playwright-image-check");
  });

  it("rethrows a failure that is not a check error", () => {
    const system: SystemAccess = {
      readTextFile: (): string => {
        throw new TypeError("disk failure");
      },
    };
    expect(() => runCli({ args: [], system, writeOut: (): void => undefined })).toThrow(
      "disk failure",
    );
  });
});

import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";
import { memoryCheckSystem } from "./fakes.test-support.js";

import type { MemoryTree } from "./fakes.test-support.js";

interface Run {
  readonly code: number;
  readonly output: readonly string[];
}

function run(args: readonly string[], tree: MemoryTree): Run {
  const output: string[] = [];
  const code = runCli({
    args,
    system: memoryCheckSystem(tree),
    writeOut: (line: string): void => {
      output.push(line);
    },
  });
  return { code, output };
}

describe("runCli", () => {
  it("prints the summary of a clean check and exits 0", () => {
    expect(run([], { "README.md": "# Ok\n" })).toEqual({
      code: 0,
      output: ["link-check: clean (1 files)"],
    });
  });

  it("prints every problem with file, line and rule and exits 1", () => {
    expect(run([], { "README.md": "# Ok\n[x](missing.md)\n" })).toEqual({
      code: 1,
      output: [
        "README.md:2: [broken-link] the link missing.md points at a file that is not in the repository",
        "link-check: 1 problem(s) in 1 files",
      ],
    });
  });

  it("reports an argument with exit code 2", () => {
    expect(run(["check"], {}).code).toBe(2);
  });
});

import { describe, expect, it } from "vitest";

import { checkLinks } from "./check.js";
import { memoryCheckSystem } from "./fakes.test-support.js";
import { formatProblem } from "./problem.js";

import type { MemoryTree } from "./fakes.test-support.js";

const PACKAGE_JSON = JSON.stringify({ scripts: { verify: "tsx tools/runner/main.ts" } }, null, 2);

const CLEAN: MemoryTree = {
  "README.md": "# Project\n\nSee [the guide](docs/guide.md#start).\n",
  "docs/guide.md": "# Guide\n\n## Start\n\nText.\n",
  "tools/runner/main.ts": "export {};\n",
  "package.json": PACKAGE_JSON,
};

function lines(tree: MemoryTree): readonly string[] {
  return checkLinks(memoryCheckSystem(tree)).problems.map(formatProblem);
}

describe("checkLinks", () => {
  it("passes on a clean tree and counts its files", () => {
    expect(checkLinks(memoryCheckSystem(CLEAN))).toEqual({ problems: [], fileCount: 4 });
  });

  it("fails on a relative link to a missing file and to a missing heading", () => {
    expect(
      lines({
        ...CLEAN,
        "README.md": "# Project\n[a](docs/missing.md)\n[b](docs/guide.md#nowhere)\n",
      }),
    ).toEqual([
      "README.md:2: [broken-link] the link docs/missing.md points at a file that is not in the repository",
      "README.md:3: [broken-link] the link docs/guide.md#nowhere points at a heading that does not exist in docs/guide.md",
    ]);
  });

  it("fails on a script of the root package.json that names a file that is not there", () => {
    const broken = JSON.stringify({ scripts: { verify: "tsx tools/gone/main.ts" } }, null, 2);
    expect(lines({ ...CLEAN, "package.json": broken })).toEqual([
      "package.json:3: [script-file] the script verify names tools/gone/main.ts, which is not in the repository",
    ]);
    expect(lines({ ...CLEAN, "tools/package.json": broken })).toEqual([]);
  });

  it("skips binary files, code and files that cannot be read", () => {
    const system = memoryCheckSystem({
      ...CLEAN,
      "docs/pic.png": "[a](gone.md)",
      "src/a.ts": "// [a](gone.md)",
    });
    const result = checkLinks({
      listFiles: () => [...system.listFiles(), "docs/vanished.md"],
      readTextFile: system.readTextFile,
    });
    expect(result).toEqual({ problems: [], fileCount: 7 });
  });

  it("sorts the problems by file and line", () => {
    const result = lines({ ...CLEAN, "z.md": "[x](gone.md)\n", "a.md": "x\n[x](gone.md)\n" });
    expect(result[0]).toMatch(/^a\.md:2:/u);
    expect(result[1]).toMatch(/^z\.md:1:/u);
  });
});

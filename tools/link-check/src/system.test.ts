import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createCheckSystem } from "./system.js";

/** Tests that start git can be slow on a loaded machine (vitest default: 5 s). */
const PROCESS_TIMEOUT_MS = 60_000;

const FILES: Readonly<Record<string, string>> = {
  "README.md": "# Project\n",
  "docs/guide.md": "# Guide\n",
  "drafts/.gitattributes": "* export-ignore\n",
  "drafts/a.md": "draft\n",
};

describe("createCheckSystem", { timeout: PROCESS_TIMEOUT_MS }, () => {
  let repository = "";

  beforeEach(() => {
    repository = mkdtempSync(join(tmpdir(), "link-check-"));
    execFileSync("git", ["init", "-q"], { cwd: repository });
    for (const [path, text] of Object.entries(FILES)) {
      mkdirSync(join(repository, path, ".."), { recursive: true });
      writeFileSync(join(repository, path), text);
    }
    execFileSync("git", ["add", "-A"], { cwd: repository });
  });

  afterEach(() => {
    rmSync(repository, { recursive: true, force: true });
  });

  it("lists the tracked files without the ones that git archive leaves out", () => {
    writeFileSync(join(repository, "untracked.md"), "x");
    expect(createCheckSystem(repository).listFiles()).toEqual(["README.md", "docs/guide.md"]);
  });

  it("lists only files that still exist", () => {
    rmSync(join(repository, "docs/guide.md"));
    expect(createCheckSystem(repository).listFiles()).toEqual(["README.md"]);
  });

  it("reads the text of a file and gives undefined for a missing file and a folder", () => {
    const system = createCheckSystem(repository);
    expect(system.readTextFile("README.md")).toBe("# Project\n");
    expect(system.readTextFile("gone.md")).toBeUndefined();
    expect(system.readTextFile("docs")).toBeUndefined();
  });
});

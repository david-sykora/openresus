import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createSystemAccess } from "./system.js";

/** Tests that start processes or scan the whole repository can be slow on a loaded machine with coverage (vitest default: 5 s). */
const PROCESS_TIMEOUT_MS = 60_000;

describe("createSystemAccess (integration with git)", { timeout: PROCESS_TIMEOUT_MS }, () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "brand-guard-"));
    execFileSync("git", ["init", "-q"], { cwd: root });
    writeFileSync(join(root, ".gitignore"), "ignored.txt\n");
    writeFileSync(join(root, "tracked.txt"), "tracked");
    writeFileSync(join(root, "ignored.txt"), "ignored");
    execFileSync("git", ["add", "tracked.txt", ".gitignore"], { cwd: root });
    writeFileSync(join(root, "untracked.txt"), "untracked");
  }, PROCESS_TIMEOUT_MS);

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  }, PROCESS_TIMEOUT_MS);

  it("lists tracked and untracked files but not ignored ones", () => {
    const files = createSystemAccess(root).listRepositoryFiles();
    expect([...files].sort()).toEqual([".gitignore", "tracked.txt", "untracked.txt"]);
  });

  it("lists staged files and reads staged content", () => {
    const system = createSystemAccess(root);
    writeFileSync(join(root, "tracked.txt"), "changed in working tree");
    expect([...system.listStagedFiles()].sort()).toEqual([".gitignore", "tracked.txt"]);
    expect(new TextDecoder().decode(system.readStagedFile("tracked.txt"))).toBe("tracked");
    expect(new TextDecoder().decode(system.readWorkingFile("tracked.txt"))).toBe(
      "changed in working tree",
    );
  });

  it("reads text files relative to the root or absolute, undefined when missing", () => {
    const system = createSystemAccess(root);
    expect(system.readTextFile("tracked.txt")).toBe("tracked");
    expect(system.readTextFile(join(root, "tracked.txt"))).toBe("tracked");
    expect(system.readTextFile("missing.txt")).toBeUndefined();
  });
});

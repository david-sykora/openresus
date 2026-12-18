import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createSystemAccess } from "./system.js";

/** Tests that start processes or scan the whole repository can be slow on a loaded machine with coverage (vitest default: 5 s). */
const PROCESS_TIMEOUT_MS = 60_000;

describe("createSystemAccess (integration with git)", { timeout: PROCESS_TIMEOUT_MS }, () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "conformance-check-"));
    execFileSync("git", ["init", "-q"], { cwd: root });
    writeFileSync(join(root, ".gitignore"), "ignored.txt\n");
    writeFileSync(join(root, "tracked.txt"), "tracked");
    writeFileSync(join(root, "ignored.txt"), "ignored");
    mkdirSync(join(root, "folder"));
    execFileSync("git", ["add", "tracked.txt", ".gitignore"], { cwd: root });
    writeFileSync(join(root, "untracked.txt"), "untracked");
  }, PROCESS_TIMEOUT_MS);

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  }, PROCESS_TIMEOUT_MS);

  it("lists tracked and untracked files but not ignored ones", () => {
    const files = createSystemAccess(root).listFiles();
    expect([...files].sort()).toEqual([".gitignore", "tracked.txt", "untracked.txt"]);
  });

  it("omits tracked files that were deleted from the working tree", () => {
    rmSync(join(root, "tracked.txt"));
    expect([...createSystemAccess(root).listFiles()].sort()).toEqual([
      ".gitignore",
      "untracked.txt",
    ]);
  });

  it("reads repository-relative files", () => {
    expect(createSystemAccess(root).readTextFile("tracked.txt")).toBe("tracked");
  });

  it("returns undefined for missing files and directories", () => {
    const system = createSystemAccess(root);
    expect(system.readTextFile("missing.txt")).toBeUndefined();
    expect(system.readTextFile("folder")).toBeUndefined();
    expect(system.readTextFile("tracked.txt/child")).toBeUndefined();
  });

  it("refuses paths outside the repository", () => {
    const system = createSystemAccess(root);
    expect(system.readTextFile("../outside.txt")).toBeUndefined();
    expect(system.readTextFile("/etc/hostname")).toBeUndefined();
  });
});

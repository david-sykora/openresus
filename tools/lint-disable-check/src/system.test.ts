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
    root = mkdtempSync(join(tmpdir(), "lint-disable-check-"));
    execFileSync("git", ["init", "-q"], { cwd: root });
    writeFileSync(join(root, ".gitignore"), "ignored.ts\n");
    writeFileSync(join(root, "tracked.ts"), "tracked");
    writeFileSync(join(root, "ignored.ts"), "ignored");
    mkdirSync(join(root, "folder"));
    mkdirSync(join(root, "sub"));
    writeFileSync(join(root, "sub", "nested.css"), "nested");
    execFileSync("git", ["add", "tracked.ts", ".gitignore", "sub/nested.css"], { cwd: root });
    writeFileSync(join(root, "untracked.ts"), "untracked");
  }, PROCESS_TIMEOUT_MS);

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  }, PROCESS_TIMEOUT_MS);

  it("lists tracked and untracked files but not ignored ones", () => {
    const files = createSystemAccess(root).listFiles();
    expect([...files].sort()).toEqual([
      ".gitignore",
      "sub/nested.css",
      "tracked.ts",
      "untracked.ts",
    ]);
  });

  it("omits tracked files that were deleted from the working tree", () => {
    rmSync(join(root, "tracked.ts"));
    expect([...createSystemAccess(root).listFiles()].sort()).toEqual([
      ".gitignore",
      "sub/nested.css",
      "untracked.ts",
    ]);
  });

  it("reads repository-relative files", () => {
    const system = createSystemAccess(root);
    expect(system.readTextFile("tracked.ts")).toBe("tracked");
    expect(system.readTextFile("sub/nested.css")).toBe("nested");
  });

  it("returns undefined for missing files and directories", () => {
    const system = createSystemAccess(root);
    expect(system.readTextFile("missing.ts")).toBeUndefined();
    expect(system.readTextFile("folder")).toBeUndefined();
    expect(system.readTextFile("tracked.ts/child")).toBeUndefined();
  });

  it("refuses paths outside the repository", () => {
    const system = createSystemAccess(root);
    expect(system.readTextFile("../outside.ts")).toBeUndefined();
    expect(system.readTextFile("/etc/hostname")).toBeUndefined();
  });
});

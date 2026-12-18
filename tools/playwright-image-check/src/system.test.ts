import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createSystemAccess } from "./system.js";

describe("createSystemAccess", () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "playwright-image-check-"));
    writeFileSync(join(root, "package.json"), "content");
    mkdirSync(join(root, "folder"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("reads a file below the root", () => {
    expect(createSystemAccess(root).readTextFile("package.json")).toBe("content");
  });

  it("answers undefined for a missing file, a directory and a path outside the root", () => {
    const system = createSystemAccess(root);
    expect(system.readTextFile("missing.json")).toBeUndefined();
    expect(system.readTextFile("folder")).toBeUndefined();
    expect(system.readTextFile("package.json/inside")).toBeUndefined();
    expect(system.readTextFile("../outside.json")).toBeUndefined();
  });
});

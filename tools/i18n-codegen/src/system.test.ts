import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createSystemAccess } from "./system.js";

describe("createSystemAccess", () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "i18n-codegen-"));
    mkdirSync(join(root, "locales", "en"), { recursive: true });
    mkdirSync(join(root, "locales", "cs"), { recursive: true });
    writeFileSync(join(root, "locales", "en", "common.json"), "{}");
    writeFileSync(join(root, "locales", "cs", "common.json"), '{"a":"b"}');
    writeFileSync(join(root, "locales", "stray.txt"), "stray");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("lists all files below a folder, sorted, with forward slashes", () => {
    expect(createSystemAccess(root).listFiles("locales")).toEqual([
      "locales/cs/common.json",
      "locales/en/common.json",
      "locales/stray.txt",
    ]);
  });

  it("lists nothing for a missing folder or a folder outside the repository", () => {
    const system = createSystemAccess(root);
    expect(system.listFiles("missing")).toEqual([]);
    expect(system.listFiles("../..")).toEqual([]);
  });

  it("reads repository-relative files", () => {
    expect(createSystemAccess(root).readTextFile("locales/cs/common.json")).toBe('{"a":"b"}');
  });

  it("returns undefined for missing files, folders and paths outside the repository", () => {
    const system = createSystemAccess(root);
    expect(system.readTextFile("locales/missing.json")).toBeUndefined();
    expect(system.readTextFile("locales")).toBeUndefined();
    expect(system.readTextFile("locales/stray.txt/child")).toBeUndefined();
    expect(system.readTextFile("../outside.txt")).toBeUndefined();
  });

  it("writes a file and creates its folder", () => {
    createSystemAccess(root).writeTextFile("src/new/keys.ts", "content");
    expect(readFileSync(join(root, "src", "new", "keys.ts"), "utf8")).toBe("content");
  });

  it("refuses to write outside the repository", () => {
    expect(() => {
      createSystemAccess(root).writeTextFile("../outside.txt", "x");
    }).toThrow("outside the repository");
  });
});

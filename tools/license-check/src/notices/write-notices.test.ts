import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { writeTestFile, writeTestPackage } from "./package-tree.test-support.js";
import { writeNotices } from "./write-notices.js";

const FILES = ["node_modules/bare/index.js", "node_modules/one/index.js"];

let root = "";
let out = "";
let errors: string[] = [];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "openresus-notices-"));
  out = join(root, "out");
  errors = [];
  mkdirSync(out);
  writeTestFile(join(root, "LICENSE"), "GPL TEXT\n");
  writeTestFile(join(root, "devices", "a", "assets", "fonts", "OFL.txt"), "OFL TEXT\n");
  writeTestFile(join(root, "devices", "b", "assets", "fonts", "OFL.txt"), "OFL TEXT\n");
  mkdirSync(join(root, "devices", "c"));
  // The approved fallback list is the real one, so the tree holds the package it is for.
  writeTestPackage(root, { name: "abstract-logging", version: "2.0.1", license: "MIT" });
  writeTestPackage(root, { name: "one", license: "ISC", files: { LICENSE: "ONE TEXT" } });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function run(files: unknown, args: readonly string[] = [out]): 0 | 2 {
  return writeNotices({
    args,
    fileList: typeof files === "string" ? files : JSON.stringify(files),
    repositoryRoot: root,
    writeError: (line) => {
      errors.push(line);
    },
  });
}

describe("writeNotices", () => {
  it("SE-07 writes the notices, the GPL text and the font licence once", () => {
    const files = ["node_modules/abstract-logging/index.js", "node_modules/one/index.js"];
    expect(run(files)).toBe(0);
    expect(errors).toEqual([]);
    const notices = readFileSync(join(out, "THIRD-PARTY-NOTICES.txt"), "utf8");
    expect(notices).toContain("Copyright (c) James Sumners");
    expect(notices).toContain("ONE TEXT");
    expect(notices).not.toContain(root);
    expect(readFileSync(join(out, "LICENSE"), "utf8")).toBe("GPL TEXT\n");
    expect(readFileSync(join(out, "OFL.txt"), "utf8")).toBe("OFL TEXT\n");
  });

  it("SE-07 writes nothing and names the package when a licence text is missing", () => {
    writeTestPackage(root, { name: "bare", license: "MIT" });
    expect(run(FILES)).toBe(2);
    expect(errors.join("\n")).toContain("bare 1.0.0 (MIT)");
    expect(readdirSync(out)).toEqual([]);
  });

  it("SE-07 fails when no device has a font licence", () => {
    rmSync(join(root, "devices"), { recursive: true });
    mkdirSync(join(root, "devices"));
    expect(run(["node_modules/abstract-logging/index.js"])).toBe(2);
    expect(errors.join("\n")).toContain("no font licence");
  });

  it("SE-07 refuses a wrong file list and wrong arguments", () => {
    for (const list of ["", "{}", "[]", "[1]"]) {
      expect(run(list), list).toBe(2);
    }
    expect(run(FILES, [])).toBe(2);
    expect(run(FILES, [out, "more"])).toBe(2);
    expect(errors).toHaveLength(6);
  });

  it("SE-07 does not hide an unexpected error", () => {
    const files = ["node_modules/abstract-logging/index.js"];
    expect(() => run(files, [join(root, "absent")])).toThrow("ENOENT");
  });
});

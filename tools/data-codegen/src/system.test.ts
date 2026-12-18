import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DataCodegenError } from "./errors.js";
import { createSystemAccess } from "./system.js";

describe("createSystemAccess", () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "data-codegen-"));
    mkdirSync(join(root, "data", "b-folder"), { recursive: true });
    mkdirSync(join(root, "data", "a-folder"), { recursive: true });
    writeFileSync(join(root, "data", "b.yaml"), "- b\n");
    writeFileSync(join(root, "data", "a.yaml"), "- a\n");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("lists the files directly inside a folder, sorted, without folders", () => {
    expect(createSystemAccess(root).listFiles("data")).toEqual(["a.yaml", "b.yaml"]);
  });

  it("lists the folders directly inside a folder, sorted, without files", () => {
    expect(createSystemAccess(root).listDirectories("data")).toEqual(["a-folder", "b-folder"]);
  });

  it("lists nothing for a missing folder, a file or a folder outside the repository", () => {
    const system = createSystemAccess(root);
    expect(system.listFiles("missing")).toEqual([]);
    expect(system.listFiles("data/a.yaml")).toEqual([]);
    expect(system.listFiles("../..")).toEqual([]);
    expect(system.listDirectories("../..")).toEqual([]);
  });

  it("lists the repository root itself", () => {
    expect(createSystemAccess(root).listDirectories(".")).toEqual(["data"]);
  });

  it("reads repository-relative files", () => {
    expect(createSystemAccess(root).readTextFile("data/a.yaml")).toBe("- a\n");
  });

  it("answers undefined for a missing file, a folder and a path outside the repository", () => {
    const system = createSystemAccess(root);
    expect(system.readTextFile("data/none.yaml")).toBeUndefined();
    expect(system.readTextFile("data/a-folder")).toBeUndefined();
    expect(system.readTextFile("data/a.yaml/inside")).toBeUndefined();
    expect(system.readTextFile("../outside.yaml")).toBeUndefined();
  });

  it("writes files and creates their folder", () => {
    createSystemAccess(root).writeTextFile("out/new/file.ts", "export {};\n");
    expect(readFileSync(join(root, "out", "new", "file.ts"), "utf8")).toBe("export {};\n");
  });

  it("refuses to write outside the repository", () => {
    const system = createSystemAccess(root);
    expect(() => {
      system.writeTextFile("../escape.ts", "x");
    }).toThrow(DataCodegenError);
  });
});

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LayoutCodegenError } from "./errors.js";
import { createSystemAccess } from "./system.js";

describe("createSystemAccess", () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "layout-codegen-"));
    mkdirSync(join(root, "devices", "b-device"), { recursive: true });
    mkdirSync(join(root, "devices", "a-device"), { recursive: true });
    writeFileSync(join(root, "devices", "stray.txt"), "stray");
    writeFileSync(join(root, "devices", "a-device", "layout.config.json"), "{}");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("lists the folders directly inside a folder, sorted, without files", () => {
    expect(createSystemAccess(root).listDirectories("devices")).toEqual(["a-device", "b-device"]);
  });

  it("lists nothing for a missing folder, a file or a folder outside the repository", () => {
    const system = createSystemAccess(root);
    expect(system.listDirectories("missing")).toEqual([]);
    expect(system.listDirectories("devices/stray.txt")).toEqual([]);
    expect(system.listDirectories("../..")).toEqual([]);
  });

  it("lists the folders of the repository root itself", () => {
    expect(createSystemAccess(root).listDirectories(".")).toEqual(["devices"]);
  });

  it("reads repository-relative files", () => {
    expect(createSystemAccess(root).readTextFile("devices/a-device/layout.config.json")).toBe("{}");
  });

  it("answers undefined for a missing file, a folder and a path outside the repository", () => {
    const system = createSystemAccess(root);
    expect(system.readTextFile("devices/none.json")).toBeUndefined();
    expect(system.readTextFile("devices/a-device")).toBeUndefined();
    expect(system.readTextFile("devices/stray.txt/inside")).toBeUndefined();
    expect(system.readTextFile("../outside.json")).toBeUndefined();
  });

  it("writes files and creates their folder", () => {
    createSystemAccess(root).writeTextFile("devices/new-device/src/out.ts", "export {};\n");
    expect(readFileSync(join(root, "devices", "new-device", "src", "out.ts"), "utf8")).toBe(
      "export {};\n",
    );
  });

  it("refuses to write outside the repository", () => {
    const system = createSystemAccess(root);
    expect(() => {
      system.writeTextFile("../escape.ts", "x");
    }).toThrow(LayoutCodegenError);
  });
});

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createMemorySystem } from "./memory-system.test-support.js";
import { createSystemAccess } from "./system.js";

describe("system access", () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "waveform-render-"));
    mkdirSync(join(root, "data", "folder"), { recursive: true });
    writeFileSync(join(root, "data", "b.json"), "{}\n");
    writeFileSync(join(root, "data", "a.json"), "[]\n");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("lists the files of a folder, sorted, without folders", () => {
    expect(createSystemAccess(root).listFiles("data")).toEqual(["a.json", "b.json"]);
  });

  it("lists nothing for a missing folder, a file or a folder outside the repository", () => {
    const system = createSystemAccess(root);

    expect(system.listFiles("missing")).toEqual([]);
    expect(system.listFiles("data/a.json")).toEqual([]);
    expect(system.listFiles("../..")).toEqual([]);
  });

  it("lists the repository root itself", () => {
    expect(createSystemAccess(root).listFiles(".")).toEqual([]);
  });

  it("reads repository-relative files", () => {
    expect(createSystemAccess(root).readTextFile("data/a.json")).toBe("[]\n");
  });

  it("answers undefined for a missing file, a folder and a path outside the repository", () => {
    const system = createSystemAccess(root);

    expect(system.readTextFile("data/none.json")).toBeUndefined();
    expect(system.readTextFile("data")).toBeUndefined();
    expect(system.readTextFile("../outside.json")).toBeUndefined();
  });

  it("reads the bytes of a repository-relative file", () => {
    writeFileSync(join(root, "data", "image.png"), Uint8Array.from([0, 137, 255]));
    const system = createSystemAccess(root);

    expect(Array.from(system.readBinaryFile("data/image.png") ?? [])).toEqual([0, 137, 255]);
    expect(system.readBinaryFile("data/none.png")).toBeUndefined();
    expect(system.readBinaryFile("data")).toBeUndefined();
    expect(system.readBinaryFile("../outside.png")).toBeUndefined();
  });

  it("writes text and binary files and creates their folders", () => {
    const system = createSystemAccess(root);

    system.writeFile("new/folder/text.json", "{}\n");
    system.writeFile("new/folder/image.png", Uint8Array.from([1, 2, 3]));

    expect(readFileSync(join(root, "new/folder/text.json"), "utf8")).toBe("{}\n");
    expect(Array.from(readFileSync(join(root, "new/folder/image.png")))).toEqual([1, 2, 3]);
  });

  it("refuses to write outside the repository", () => {
    expect(() => {
      createSystemAccess(root).writeFile("../escape.txt", "x");
    }).toThrow("refusing to write outside the repository");
  });
});

describe("memory system", () => {
  it("lists the files directly inside a folder and reads back what was written", () => {
    const system = createMemorySystem({
      "a/one.json": "1",
      "a/b/two.json": "2",
      "c/three.json": "3",
    });
    system.writeFile("a/four.json", "4");
    system.writeFile("a/image.png", Uint8Array.from([9]));

    expect(system.listFiles("a")).toEqual(["four.json", "image.png", "one.json"]);
    expect(system.readTextFile("a/four.json")).toBe("4");
    expect(system.readTextFile("a/image.png")).toBeUndefined();
    expect(system.readTextFile("none")).toBeUndefined();
  });

  it("reads written bytes back, and text files as their UTF-8 bytes", () => {
    const system = createMemorySystem({ "a/one.json": "1" });
    system.writeFile("a/image.png", Uint8Array.from([9]));

    expect(Array.from(system.readBinaryFile("a/image.png") ?? [])).toEqual([9]);
    expect(Array.from(system.readBinaryFile("a/one.json") ?? [])).toEqual([49]);
    expect(system.readBinaryFile("none")).toBeUndefined();
  });
});

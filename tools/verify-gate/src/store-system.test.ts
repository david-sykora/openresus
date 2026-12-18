import { describe, expect, it } from "vitest";

import { TREE_A } from "./fakes.test-support.js";
import { createStampStore, GateStoreError } from "./store-system.js";

import type { FileSystemPort } from "./store-system.js";

interface FakeFileSystem extends FileSystemPort {
  readonly calls: string[];
  readonly files: Map<string, string>;
}

function createFileSystem(): FakeFileSystem {
  const calls: string[] = [];
  const files = new Map<string, string>();
  return {
    calls,
    files,
    makeDirectory: (path): Promise<void> => {
      calls.push(`mkdir ${path}`);
      return Promise.resolve();
    },
    writeFile: (path, content): Promise<void> => {
      calls.push(`write ${path}`);
      files.set(path, content);
      return Promise.resolve();
    },
    renameFile: (from, to): Promise<void> => {
      calls.push(`rename ${from} ${to}`);
      const content = files.get(from) ?? "";
      files.delete(from);
      files.set(to, content);
      return Promise.resolve();
    },
    readFile: (path): Promise<string> => {
      const content = files.get(path);
      if (content === undefined) {
        return Promise.reject(Object.assign(new Error("missing"), { code: "ENOENT" }));
      }
      return Promise.resolve(content);
    },
  };
}

describe("stamp store", () => {
  it("writes a temporary file first and renames it to the stamp path", async () => {
    const fileSystem = createFileSystem();
    const store = createStampStore(fileSystem, "/repo", "/repo/.git", () => "123-abc");
    await store.write(TREE_A, "{}\n");
    const target = `/repo/.git/verify-gate/stamps/${TREE_A}.json`;
    expect(fileSystem.calls).toEqual([
      "mkdir /repo/.git/verify-gate/stamps",
      `write ${target}.123-abc.tmp`,
      `rename ${target}.123-abc.tmp ${target}`,
    ]);
    expect(await store.read(TREE_A)).toBe("{}\n");
    expect([...fileSystem.files.keys()]).toEqual([target]);
  });

  it("keeps stamps in the git common directory and logs in the checkout", async () => {
    const fileSystem = createFileSystem();
    const store = createStampStore(fileSystem, "/repo/.worktrees/w", "/repo/.git", () => "x");
    await store.write(TREE_A, "{}");
    await store.writeLog("a.log", "t");
    expect([...fileSystem.files.keys()].sort()).toEqual([
      "/repo/.git/verify-gate/stamps/" + TREE_A + ".json",
      "/repo/.worktrees/w/.verify-gate/logs/a.log",
    ]);
  });

  it("two runs use two different temporary files", async () => {
    const fileSystem = createFileSystem();
    let counter = 0;
    const store = createStampStore(
      fileSystem,
      "/repo",
      "/repo/.git",
      () => `run${String((counter += 1))}`,
    );
    await Promise.all([store.write(TREE_A, "one"), store.write(TREE_A, "two")]);
    const temporaries = fileSystem.calls.filter((call) => call.startsWith("write "));
    expect(new Set(temporaries).size).toBe(2);
  });

  it("reads a missing stamp as undefined and rethrows other read errors", async () => {
    const fileSystem = createFileSystem();
    const store = createStampStore(fileSystem, "/repo", "/repo/.git", () => "x");
    expect(await store.read(TREE_A)).toBeUndefined();
    const broken = createStampStore(
      { ...fileSystem, readFile: () => Promise.reject(new Error("denied")) },
      "/repo",
      "/repo/.git",
      () => "x",
    );
    await expect(broken.read(TREE_A)).rejects.toThrow("denied");
  });

  it("rejects a tree hash that could leave the stamp folder", async () => {
    const store = createStampStore(createFileSystem(), "/repo", "/repo/.git", () => "x");
    await expect(store.write("../../evil", "x")).rejects.toBeInstanceOf(GateStoreError);
    await expect(store.read("../../evil")).rejects.toBeInstanceOf(GateStoreError);
  });

  it("writes a log and returns its path relative to the repository", async () => {
    const fileSystem = createFileSystem();
    const store = createStampStore(fileSystem, "/repo", "/repo/.git", () => "x");
    expect(await store.writeLog("abc-1-verify.log", "text")).toBe(
      ".verify-gate/logs/abc-1-verify.log",
    );
    expect(fileSystem.files.get("/repo/.verify-gate/logs/abc-1-verify.log")).toBe("text");
  });

  it("rejects a log name with a path in it", async () => {
    const store = createStampStore(createFileSystem(), "/repo", "/repo/.git", () => "x");
    await expect(store.writeLog("../x.log", "t")).rejects.toBeInstanceOf(GateStoreError);
  });
});

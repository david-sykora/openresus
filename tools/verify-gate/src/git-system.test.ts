import { describe, expect, it } from "vitest";

import { createGitPort, parseStatus } from "./git-system.js";

describe("git edge", () => {
  it("lists modified, staged, untracked and renamed paths from the porcelain status", () => {
    const text = [" M src/a.ts", "A  src/b.ts", "?? new.ts", "R  moved.ts", "old.ts", ""].join(
      "\0",
    );
    expect(parseStatus(text)).toEqual(["src/a.ts", "src/b.ts", "new.ts", "moved.ts", "old.ts"]);
  });

  it("reports no paths for a clean tree", () => {
    expect(parseStatus("")).toEqual([]);
  });

  it("keeps a rename entry without its old path", () => {
    expect(parseStatus("R  moved.ts\0")).toEqual(["moved.ts"]);
  });

  it("asks git for the head, the tree and the status with untracked files", async () => {
    const calls: string[][] = [];
    const git = createGitPort((args) => {
      calls.push([...args]);
      return Promise.resolve(args[0] === "status" ? "?? x.ts\0" : "abc\n");
    });
    expect(await git.commonDir()).toBe("abc");
    expect(await git.headCommit()).toBe("abc");
    expect(await git.headTree()).toBe("abc");
    expect(await git.dirtyPaths()).toEqual(["x.ts"]);
    expect(calls).toEqual([
      ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      ["rev-parse", "HEAD"],
      ["rev-parse", "HEAD^{tree}"],
      ["status", "--porcelain=v1", "-z", "--untracked-files=all"],
    ]);
  });

  it("reads commits with their trees and changed paths between trees", async () => {
    const git = createGitPort((args) =>
      Promise.resolve(args[0] === "log" ? "c1 t1\nc2 t2\n\n" : "docs/a.md\0docs/b.md\0"),
    );
    expect(await git.recentCommits(5)).toEqual([
      { commit: "c1", tree: "t1" },
      { commit: "c2", tree: "t2" },
    ]);
    expect(await git.changedPaths("t1", "t2")).toEqual(["docs/a.md", "docs/b.md"]);
  });
});

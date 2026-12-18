import { describe, expect, it } from "vitest";

import { isAllowedPath, runCheck } from "./check.js";
import {
  COMMIT_1,
  COMMIT_2,
  COMMIT_3,
  TREE_A,
  TREE_B,
  TREE_C,
  changeKey,
  createFakeGit,
  createFakeRepository,
  createFakeStore,
  createStamp,
  stampText,
} from "./fakes.test-support.js";

import type { FakeRepository, FakeStore } from "./fakes.test-support.js";

interface Harness {
  readonly store: FakeStore;
  readonly out: string[];
  readonly err: string[];
  check(allow?: readonly string[]): Promise<number>;
}

function createHarness(repositoryOverrides: Partial<FakeRepository> = {}): Harness {
  const repository = createFakeRepository(repositoryOverrides);
  const store = createFakeStore();
  const out: string[] = [];
  const err: string[] = [];
  return {
    store,
    out,
    err,
    check: (allow = []): Promise<number> =>
      runCheck(allow, {
        git: createFakeGit(repository),
        store,
        write: (text) => out.push(text),
        writeError: (text) => err.push(text),
      }),
  };
}

describe("gate:check", () => {
  it("passes on a clean tree with a stamp and prints commit, time and durations", async () => {
    const harness = createHarness();
    harness.store.stamps.set(TREE_A, stampText(TREE_A));
    expect(await harness.check()).toBe(0);
    const text = harness.out.join("");
    expect(text).toContain(COMMIT_1);
    expect(text).toContain("2026-10-15T10:03:00.000Z");
    expect(text).toContain("verify");
    expect(text).toContain("60.0s");
  });

  it("fails on a dirty tree and names the paths", async () => {
    const harness = createHarness({ dirty: ["a.ts"] });
    harness.store.stamps.set(TREE_A, stampText(TREE_A));
    expect(await harness.check()).toBe(1);
    expect(harness.err.join("")).toContain("(dirty-tree)");
    expect(harness.err.join("")).toContain("a.ts");
  });

  it("fails when there is no stamp for this tree", async () => {
    const harness = createHarness();
    expect(await harness.check()).toBe(1);
    expect(harness.err.join("")).toContain("(no-stamp)");
  });

  it("fails on an unreadable stamp", async () => {
    const harness = createHarness();
    harness.store.stamps.set(TREE_A, "{broken");
    expect(await harness.check()).toBe(1);
    expect(harness.err.join("")).toContain("(unreadable-stamp)");
  });

  it("fails on a stamp of an old format", async () => {
    const harness = createHarness();
    harness.store.stamps.set(TREE_A, JSON.stringify({ ...createStamp(TREE_A), version: 0 }));
    expect(await harness.check()).toBe(1);
    expect(harness.err.join("")).toContain("(old-format)");
  });

  it("fails on a stamp with a failed command", async () => {
    const harness = createHarness();
    const stamp = createStamp(TREE_A);
    harness.store.stamps.set(
      TREE_A,
      JSON.stringify({ ...stamp, commands: stamp.commands.map((c) => ({ ...c, exitCode: 1 })) }),
    );
    expect(await harness.check()).toBe(1);
    expect(harness.err.join("")).toContain("(failed-command)");
  });

  it("does not fall back to an ancestor when the stamp of this tree is unreadable", async () => {
    const harness = createHarness({ history: [{ commit: COMMIT_2, tree: TREE_B }] });
    harness.store.stamps.set(TREE_A, "{broken");
    harness.store.stamps.set(TREE_B, stampText(TREE_B));
    expect(await harness.check(["records/reviews/X.md"])).toBe(1);
    expect(harness.err.join("")).toContain("(unreadable-stamp)");
  });
});

describe("gate:check --allow-docs", () => {
  const ALLOWED = ["records/reviews/TASK-01.md", "records/tasks/TASK-01.md"];

  function withAncestor(changed: readonly string[]): Harness {
    const harness = createHarness({
      history: [{ commit: COMMIT_2, tree: TREE_B }],
      changes: { [changeKey(TREE_B, TREE_A)]: changed },
    });
    harness.store.stamps.set(TREE_B, stampText(TREE_B, { commit: COMMIT_2 }));
    return harness;
  }

  it("accepts the stamp of an ancestor whose tree differs only in the listed paths", async () => {
    const harness = withAncestor(["records/reviews/TASK-01.md"]);
    expect(await harness.check(ALLOWED)).toBe(0);
    expect(harness.out.join("")).toContain(`ancestor ${COMMIT_2}`);
  });

  it("accepts a folder entry and a leading ./ in the listed paths", async () => {
    const harness = withAncestor(["records/reviews/TASK-01.md"]);
    expect(await harness.check(["./records/reviews/"])).toBe(0);
  });

  it("rejects an ancestor stamp when any other path differs", async () => {
    const harness = withAncestor(["records/reviews/TASK-01.md", "src/code.ts"]);
    expect(await harness.check(ALLOWED)).toBe(1);
    expect(harness.err.join("")).toContain("(no-stamp)");
    expect(harness.err.join("")).toContain("differs only in");
  });

  it("rejects a path that merely starts with an allowed file name", async () => {
    const harness = withAncestor(["records/reviews/TASK-01.md.bak"]);
    expect(await harness.check(ALLOWED)).toBe(1);
  });

  it("skips ancestors without a valid stamp and finds an older stamped one", async () => {
    const harness = createHarness({
      history: [
        { commit: COMMIT_1, tree: TREE_A },
        { commit: COMMIT_2, tree: TREE_B },
        { commit: COMMIT_3, tree: TREE_C },
      ],
      changes: { [changeKey(TREE_C, TREE_A)]: ["records/reviews/TASK-01.md"] },
    });
    harness.store.stamps.set(TREE_B, "{broken");
    harness.store.stamps.set(TREE_C, stampText(TREE_C, { commit: COMMIT_3 }));
    expect(await harness.check(ALLOWED)).toBe(0);
    expect(harness.out.join("")).toContain(`ancestor ${COMMIT_3}`);
  });

  it("fails without --allow-docs even when an ancestor is stamped", async () => {
    const harness = withAncestor(["records/reviews/TASK-01.md"]);
    expect(await harness.check()).toBe(1);
  });

  it("still requires a clean tree with --allow-docs", async () => {
    const harness = createHarness({ dirty: ["x"] });
    expect(await harness.check(ALLOWED)).toBe(1);
    expect(harness.err.join("")).toContain("(dirty-tree)");
  });

  it("isAllowedPath matches exact files and folders only", () => {
    expect(isAllowedPath("a/b.md", ["a/b.md"])).toBe(true);
    expect(isAllowedPath("a/b.md", ["a/"])).toBe(true);
    expect(isAllowedPath("a/b.md", ["a"])).toBe(false);
    expect(isAllowedPath("ab/c.md", ["a/"])).toBe(false);
  });
});

describe("merge check", () => {
  it("a merge commit with the stamped tree passes without a new run", async () => {
    // The merge commit has its own SHA, but the same tree as the reviewed branch tip.
    const harness = createHarness({
      commit: COMMIT_3,
      tree: TREE_A,
      history: [{ commit: COMMIT_1, tree: TREE_A }],
    });
    harness.store.stamps.set(TREE_A, stampText(TREE_A, { commit: COMMIT_1 }));
    expect(await harness.check()).toBe(0);
    expect(harness.out.join("")).toContain(COMMIT_1);
  });

  it("a merge whose tree is new (main moved) has no stamp and fails", async () => {
    const harness = createHarness({ commit: COMMIT_3, tree: TREE_C });
    harness.store.stamps.set(TREE_A, stampText(TREE_A));
    expect(await harness.check()).toBe(1);
    expect(harness.err.join("")).toContain("(no-stamp)");
  });

  it("a merge that differs from the stamped tree only in allowed docs passes", async () => {
    const harness = createHarness({
      commit: COMMIT_3,
      tree: TREE_C,
      history: [{ commit: COMMIT_1, tree: TREE_A }],
      changes: { [changeKey(TREE_A, TREE_C)]: ["records/roadmap.md"] },
    });
    harness.store.stamps.set(TREE_A, stampText(TREE_A));
    expect(await harness.check(["records/roadmap.md"])).toBe(0);
  });
});

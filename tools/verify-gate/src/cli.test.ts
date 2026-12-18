import { describe, expect, it } from "vitest";

import { gateMain, parseCommandLine } from "./cli.js";
import {
  TREE_A,
  createFakeGit,
  createFakeRepository,
  createFakeRunner,
  createFakeStore,
  createSteppingClock,
  stampText,
} from "./fakes.test-support.js";

import type { GateCliContext } from "./cli.js";

interface TestContext extends GateCliContext {
  readonly out: string[];
  readonly err: string[];
}

function createContext(): TestContext {
  const git = createFakeGit(createFakeRepository());
  const store = createFakeStore();
  store.stamps.set(TREE_A, stampText(TREE_A));
  const out: string[] = [];
  const err: string[] = [];
  const write = (text: string): void => {
    out.push(text);
  };
  return {
    out,
    err,
    gate: {
      git,
      store: createFakeStore(),
      runCommand: createFakeRunner().run,
      clock: createSteppingClock(0, 1),
      write,
      signal: new AbortController().signal,
      runId: "test-run",
    },
    check: {
      git,
      store,
      write,
      writeError: (text): void => {
        err.push(text);
      },
    },
  };
}

describe("command line", () => {
  it("parses run, check and check with allowed paths", () => {
    expect(parseCommandLine(["run"])).toEqual({ kind: "run" });
    expect(parseCommandLine(["check"])).toEqual({ kind: "check", allowDocs: [] });
    expect(parseCommandLine(["check", "--", "--allow-docs", "a.md", "b/"])).toEqual({
      kind: "check",
      allowDocs: ["a.md", "b/"],
    });
  });

  it("rejects unknown commands, extra arguments and an empty path list", () => {
    expect(parseCommandLine([]).kind).toBe("usage");
    expect(parseCommandLine(["verify"]).kind).toBe("usage");
    expect(parseCommandLine(["run", "x"]).kind).toBe("usage");
    expect(parseCommandLine(["check", "x"]).kind).toBe("usage");
    expect(parseCommandLine(["check", "--allow-docs"]).kind).toBe("usage");
    expect(parseCommandLine(["check", "--allow-docs", "--other"]).kind).toBe("usage");
  });

  it("prints usage and exits 2 for a bad command line", async () => {
    const context = createContext();
    expect(await gateMain(["nonsense"], context)).toBe(2);
    expect(context.err.join("")).toContain("usage:");
  });

  it("dispatches check to the stamp check", async () => {
    const context = createContext();
    expect(await gateMain(["check"], context)).toBe(0);
    expect(context.out.join("")).toContain("gate:check: OK");
  });

  it("dispatches run to the gate", async () => {
    const context = createContext();
    expect(await gateMain(["run"], context)).toBe(0);
    expect(context.out.join("")).toContain("gate summary");
  });
});

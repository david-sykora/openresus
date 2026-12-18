import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { runCheck } from "./check.js";
import { createStamp } from "./fakes.test-support.js";
import { EXIT_REFUSED, runGate } from "./gate.js";
import { createGitPort } from "./git-system.js";
import { serializeStamp } from "./stamp.js";
import { createStampStore } from "./store-system.js";

import type { GitPort, StampStore } from "./ports.js";

/** These tests start git processes, which can be slow on a loaded machine (vitest default: 5 s). */
const PROCESS_TIMEOUT_MS = 60_000;

/** The environment of git without the variables a surrounding hook or git command sets. */
function cleanEnvironment(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
  );
}

const GIT_OPTIONS = [
  "-c",
  "user.name=Gate Test",
  "-c",
  "user.email=gate-test@example.invalid",
  "-c",
  "commit.gpgsign=false",
  "-c",
  "core.hooksPath=/dev/null",
] as const;

function git(directory: string, args: readonly string[]): string {
  return execFileSync("git", [...GIT_OPTIONS, ...args], {
    cwd: directory,
    env: cleanEnvironment(),
    encoding: "utf8",
  });
}

function gitPortOf(directory: string): GitPort {
  return createGitPort((args) => Promise.resolve(git(directory, args)));
}

async function storeOf(directory: string, port: GitPort): Promise<StampStore> {
  return createStampStore(
    {
      makeDirectory: async (path) => {
        await mkdir(path, { recursive: true });
      },
      writeFile: (path, content) => writeFile(path, content, "utf8"),
      renameFile: rename,
      readFile: (path) => readFile(path, "utf8"),
    },
    directory,
    await port.commonDir(),
    () => "test-run",
  );
}

interface Output {
  readonly text: () => string;
  readonly write: (text: string) => void;
}

function createOutput(): Output {
  const parts: string[] = [];
  return {
    text: (): string => parts.join(""),
    write: (text: string): void => {
      parts.push(text);
    },
  };
}

describe("gate in a worktree of the repository", { timeout: PROCESS_TIMEOUT_MS }, () => {
  let root = "";
  let main = "";
  let worktree = "";

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "verify-gate-worktree-")));
    main = join(root, "main");
    mkdirSync(main);
    git(main, ["init", "-q", "--initial-branch=main"]);
    writeFileSync(join(main, ".gitignore"), "/.worktrees/\n");
    writeFileSync(join(main, "file.txt"), "content\n");
    git(main, ["add", "."]);
    git(main, ["commit", "-q", "-m", "first"]);
    worktree = join(main, ".worktrees", "w");
    git(main, ["worktree", "add", "-q", worktree, "-b", "task/w", "HEAD"]);
  }, PROCESS_TIMEOUT_MS);

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  }, PROCESS_TIMEOUT_MS);

  it("the worktree and the main checkout share one git common directory", async () => {
    const fromMain = await gitPortOf(main).commonDir();
    const fromWorktree = await gitPortOf(worktree).commonDir();
    expect(fromWorktree).toBe(fromMain);
    expect(fromMain).toBe(join(main, ".git"));
  });

  it("gate:check in the worktree passes with a stamp that the main checkout wrote", async () => {
    const mainPort = gitPortOf(main);
    const tree = await mainPort.headTree();
    const mainStore = await storeOf(main, mainPort);
    await mainStore.write(tree, serializeStamp(createStamp(tree)));

    const worktreePort = gitPortOf(worktree);
    const output = createOutput();
    const exitCode = await runCheck([], {
      git: worktreePort,
      store: await storeOf(worktree, worktreePort),
      write: output.write,
      writeError: output.write,
    });
    expect(exitCode).toBe(0);
    expect(output.text()).toContain("gate:check: OK");
  });

  it("gate:check in the worktree names the missing stamp, as in the main checkout", async () => {
    const worktreePort = gitPortOf(worktree);
    const output = createOutput();
    const exitCode = await runCheck([], {
      git: worktreePort,
      store: await storeOf(worktree, worktreePort),
      write: output.write,
      writeError: output.write,
    });
    expect(exitCode).toBe(1);
    expect(output.text()).toContain("no stamp");
  });

  it("gate:check in the worktree fails for a dirty worktree even when the stamp exists", async () => {
    const mainPort = gitPortOf(main);
    const tree = await mainPort.headTree();
    await (await storeOf(main, mainPort)).write(tree, serializeStamp(createStamp(tree)));
    writeFileSync(join(worktree, "extra.txt"), "x\n");

    const worktreePort = gitPortOf(worktree);
    const output = createOutput();
    const exitCode = await runCheck([], {
      git: worktreePort,
      store: await storeOf(worktree, worktreePort),
      write: output.write,
      writeError: output.write,
    });
    expect(exitCode).toBe(1);
    expect(output.text()).toContain("extra.txt");
  });

  it("gate refuses a dirty worktree and starts no command", async () => {
    writeFileSync(join(worktree, "file.txt"), "changed\n");
    writeFileSync(join(worktree, "untracked.txt"), "new\n");
    const worktreePort = gitPortOf(worktree);
    const output = createOutput();
    const started: string[] = [];
    const exitCode = await runGate({
      git: worktreePort,
      store: await storeOf(worktree, worktreePort),
      runCommand: (command) => {
        started.push(command.name);
        return Promise.reject(new Error("no command may start in a dirty worktree"));
      },
      clock: { nowMs: (): number => 0 },
      write: output.write,
      signal: new AbortController().signal,
      runId: "worktree-test",
    });
    expect(exitCode).toBe(EXIT_REFUSED);
    expect(started).toEqual([]);
    expect(output.text()).toContain("file.txt");
    expect(output.text()).toContain("untracked.txt");
  });

  it("a dirty worktree does not make the main checkout dirty, and the stamp store stays shared", async () => {
    writeFileSync(join(worktree, "untracked.txt"), "new\n");
    expect(await gitPortOf(main).dirtyPaths()).toEqual([]);
    expect(await gitPortOf(worktree).dirtyPaths()).toEqual(["untracked.txt"]);
    const stampFolder = join(await gitPortOf(worktree).commonDir(), "verify-gate");
    const worktreePort = gitPortOf(worktree);
    const tree = await worktreePort.headTree();
    await (await storeOf(worktree, worktreePort)).write(tree, serializeStamp(createStamp(tree)));
    expect(readFileSync(join(stampFolder, "stamps", `${tree}.json`), "utf8")).toContain(tree);
  });
});

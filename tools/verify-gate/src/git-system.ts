import type { CommitInfo, GitPort } from "./ports.js";

/** Runs `git` with the arguments in the repository and returns its standard output. */
export type ExecGit = (args: readonly string[]) => Promise<string>;

const STATUS_CODE_LENGTH = 3;

function splitNul(text: string): readonly string[] {
  return text.split("\0").filter((entry) => entry !== "");
}

/**
 * Paths from `git status --porcelain=v1 -z`: every entry is `XY path`; a rename or copy is followed
 * by one extra entry with the old path.
 */
export function parseStatus(text: string): readonly string[] {
  const queue = [...splitNul(text)];
  const paths: string[] = [];
  while (queue.length > 0) {
    const entry = queue.shift() ?? "";
    paths.push(entry.slice(STATUS_CODE_LENGTH));
    if (/^(?:R|C|.R|.C)/.test(entry)) {
      const original = queue.shift();
      if (original !== undefined) {
        paths.push(original);
      }
    }
  }
  return paths;
}

function parseCommits(text: string): readonly CommitInfo[] {
  return text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [commit = "", tree = ""] = line.trim().split(" ");
      return { commit, tree };
    });
}

/** The git questions of the gate, answered by `git` plumbing. */
export function createGitPort(exec: ExecGit): GitPort {
  return {
    headCommit: async (): Promise<string> => (await exec(["rev-parse", "HEAD"])).trim(),
    commonDir: async (): Promise<string> =>
      (await exec(["rev-parse", "--path-format=absolute", "--git-common-dir"])).trim(),
    headTree: async (): Promise<string> => (await exec(["rev-parse", "HEAD^{tree}"])).trim(),
    dirtyPaths: async (): Promise<readonly string[]> =>
      parseStatus(await exec(["status", "--porcelain=v1", "-z", "--untracked-files=all"])),
    recentCommits: async (limit: number): Promise<readonly CommitInfo[]> =>
      parseCommits(
        await exec(["log", "--topo-order", "--format=%H %T", "-n", String(limit), "HEAD"]),
      ),
    changedPaths: async (fromTree: string, toTree: string): Promise<readonly string[]> =>
      splitNul(await exec(["diff-tree", "-r", "--name-only", "-z", fromTree, toTree])),
  };
}

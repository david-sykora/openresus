import { formatDuration } from "./format.js";
import { evaluateStamp } from "./stamp.js";

import type { GitPort, StampStore, WriteText } from "./ports.js";
import type { Stamp, StampProblem } from "./stamp.js";

/** Exit code when the check does not pass. */
export const EXIT_CHECK_FAILED = 1;
/** Exit code for bad arguments. */
export const EXIT_USAGE = 2;

const COMMAND_COLUMN_WIDTH = 12;

/** Commits looked at for `--allow-docs`. */
export const ANCESTOR_SCAN_LIMIT = 200;

/** Why `gate:check` does not pass. */
export type CheckReason = "dirty-tree" | "no-stamp" | StampProblem;

/** Everything `gate:check` needs from the outside. */
export interface CheckDeps {
  readonly git: GitPort;
  readonly store: StampStore;
  readonly write: WriteText;
  readonly writeError: WriteText;
}

interface AncestorMatch {
  readonly commit: string;
  readonly stamp: Stamp;
  readonly changed: readonly string[];
}

function normalize(path: string): string {
  return path.replace(/^\.\//, "");
}

/** Whether a changed path is one of the allowed files or lies in an allowed folder (`dir/`). */
export function isAllowedPath(path: string, allowed: readonly string[]): boolean {
  return allowed.some((entry) => (entry.endsWith("/") ? path.startsWith(entry) : path === entry));
}

async function findAncestorStamp(
  headTree: string,
  allowed: readonly string[],
  deps: CheckDeps,
): Promise<AncestorMatch | undefined> {
  const commits = await deps.git.recentCommits(ANCESTOR_SCAN_LIMIT);
  for (const candidate of commits) {
    if (candidate.tree === headTree) {
      continue;
    }
    const raw = await deps.store.read(candidate.tree);
    if (raw === undefined) {
      continue;
    }
    const verdict = evaluateStamp(raw, candidate.tree);
    if (verdict.kind !== "valid") {
      continue;
    }
    const changed = await deps.git.changedPaths(candidate.tree, headTree);
    if (changed.every((path) => isAllowedPath(path, allowed))) {
      return { commit: candidate.commit, stamp: verdict.stamp, changed };
    }
  }
  return undefined;
}

function describeStamp(stamp: Stamp, note: string): string {
  const lines = [
    `gate:check: OK${note}`,
    `commit    ${stamp.commit}`,
    `tree      ${stamp.treeHash}`,
    `started   ${stamp.startedAt}`,
    `finished  ${stamp.finishedAt}`,
    ...stamp.commands.map(
      (command) =>
        `${command.name.padEnd(COMMAND_COLUMN_WIDTH)}PASS  ${formatDuration(command.durationMs)}`,
    ),
  ];
  return `${lines.join("\n")}\n`;
}

function fail(deps: CheckDeps, reason: CheckReason, detail: string): number {
  deps.writeError(`gate:check: FAILED (${reason}): ${detail}\n`);
  return EXIT_CHECK_FAILED;
}

/**
 * `pnpm gate:check`: passes only on a clean tree with a valid stamp for `HEAD^{tree}`. With
 * `allowDocs` it also accepts the stamp of the nearest stamped ancestor whose tree differs from
 * `HEAD^{tree}` only in those paths. It never runs a test.
 *
 * @returns 0 when the stamp is valid, {@link EXIT_CHECK_FAILED} with the reason on the error output otherwise.
 */
export async function runCheck(allowDocs: readonly string[], deps: CheckDeps): Promise<number> {
  const dirty = await deps.git.dirtyPaths();
  if (dirty.length > 0) {
    return fail(deps, "dirty-tree", `uncommitted paths: ${dirty.join(", ")}`);
  }
  const headTree = await deps.git.headTree();
  const raw = await deps.store.read(headTree);
  if (raw !== undefined) {
    const verdict = evaluateStamp(raw, headTree);
    if (verdict.kind === "valid") {
      deps.write(describeStamp(verdict.stamp, ""));
      return 0;
    }
    return fail(deps, verdict.problem, verdict.detail);
  }
  const allowed = allowDocs.map(normalize);
  const match = allowed.length === 0 ? undefined : await findAncestorStamp(headTree, allowed, deps);
  if (match === undefined) {
    const hint =
      allowed.length === 0 ? "" : ` (no stamped ancestor differs only in ${allowed.join(", ")})`;
    return fail(deps, "no-stamp", `no stamp for tree ${headTree}${hint}; run pnpm gate`);
  }
  deps.write(
    describeStamp(
      match.stamp,
      ` (stamp of ancestor ${match.commit}; tree differs only in ${match.changed.join(", ")})`,
    ),
  );
  return 0;
}

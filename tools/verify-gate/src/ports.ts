/** Wall clock of the gate; injected so the stamp times and durations are testable (TS-40). */
export interface Clock {
  /** Milliseconds since the Unix epoch. */
  nowMs(): number;
}

/** One commit of the history with the tree it contains. */
export interface CommitInfo {
  readonly commit: string;
  readonly tree: string;
}

/** The few git questions the gate asks. */
export interface GitPort {
  /** SHA of `HEAD`. */
  headCommit(): Promise<string>;
  /** Absolute path of the git common directory (`git rev-parse --git-common-dir`), shared by all worktrees. */
  commonDir(): Promise<string>;
  /** Hash of `HEAD^{tree}`. */
  headTree(): Promise<string>;
  /** Modified, staged and untracked paths that git does not ignore; empty when the tree is clean. */
  dirtyPaths(): Promise<readonly string[]>;
  /** `HEAD` and its ancestors, newest first, at most `limit` commits. */
  recentCommits(limit: number): Promise<readonly CommitInfo[]>;
  /** Paths whose content differs between two trees. */
  changedPaths(fromTree: string, toTree: string): Promise<readonly string[]>;
}

/** Stamps in the git common directory (shared by all worktrees) and logs below `.verify-gate/` of the checkout. */
export interface StampStore {
  /** The stamp file of a tree, or `undefined` when there is none. */
  read(treeHash: string): Promise<string | undefined>;
  /** Writes the stamp of a tree atomically (temporary file, then rename). */
  write(treeHash: string, content: string): Promise<void>;
  /** Writes a log file and returns its path relative to the repository root. */
  writeLog(fileName: string, content: string): Promise<string>;
}

/** One command the gate runs. */
export interface GateCommand {
  /** Short name used in blocks, summary and stamp (`verify`, `e2e`, `e2e:visual`). */
  readonly name: string;
  /** Arguments of `pnpm`. */
  readonly pnpmArguments: readonly string[];
  /** Environment variables added to the process (for example the container name of the visual run). */
  readonly environment?: Readonly<Record<string, string>>;
  /**
   * A program and its arguments that run after the process tree of a stopped command has ended, to
   * remove what a signal cannot reach (a Docker container, which the Docker daemon owns).
   */
  readonly stopCleanup?: readonly string[];
}

/** What a finished process left behind. */
export interface ProcessOutcome {
  readonly exitCode: number;
  /** Everything the process printed until it ended (or was stopped). */
  readonly output: string;
  /** True when the abort signal ended the process before it ended on its own. */
  readonly stopped: boolean;
}

/**
 * Runs one command to its end, or stops it with its whole process tree when `signal` aborts.
 * Resolves when the tree has ended (a stopped command resolves with `stopped: true` and the output
 * so far); rejects only when the command cannot be started.
 */
export type CommandRunner = (command: GateCommand, signal: AbortSignal) => Promise<ProcessOutcome>;

/** Writes one piece of text to the output. */
export type WriteText = (text: string) => void;

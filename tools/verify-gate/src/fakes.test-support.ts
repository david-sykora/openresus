import { serializeStamp, STAMP_VERSION } from "./stamp.js";

import type {
  Clock,
  CommitInfo,
  GateCommand,
  GitPort,
  ProcessOutcome,
  StampStore,
} from "./ports.js";
import type { Stamp } from "./stamp.js";

/** Test doubles for the ports of the gate. */

export const TREE_A = "a".repeat(40);
export const TREE_B = "b".repeat(40);
export const TREE_C = "c".repeat(40);
export const COMMIT_1 = "1".repeat(40);
export const COMMIT_2 = "2".repeat(40);
export const COMMIT_3 = "3".repeat(40);

/** A clock that advances by a fixed step on every reading. */
export function createSteppingClock(startMs: number, stepMs: number): Clock {
  let current = startMs - stepMs;
  return {
    nowMs: (): number => {
      current += stepMs;
      return current;
    },
  };
}

/** Mutable state of a fake repository. */
export interface FakeRepository {
  commit: string;
  tree: string;
  dirty: readonly string[];
  history: readonly CommitInfo[];
  changes: Readonly<Record<string, readonly string[]>>;
  /** Runs after every `headTree` call; lets a test change the repository during a run. */
  onHeadTree?: (repository: FakeRepository) => void;
}

export function createFakeRepository(overrides: Partial<FakeRepository> = {}): FakeRepository {
  return { commit: COMMIT_1, tree: TREE_A, dirty: [], history: [], changes: {}, ...overrides };
}

/** The key under which {@link FakeRepository.changes} lists the paths between two trees. */
export function changeKey(fromTree: string, toTree: string): string {
  return `${fromTree}..${toTree}`;
}

export function createFakeGit(repository: FakeRepository): GitPort {
  return {
    commonDir: (): Promise<string> => Promise.resolve("/repo/.git"),
    headCommit: (): Promise<string> => Promise.resolve(repository.commit),
    headTree: (): Promise<string> => {
      const tree = repository.tree;
      repository.onHeadTree?.(repository);
      return Promise.resolve(tree);
    },
    dirtyPaths: (): Promise<readonly string[]> => Promise.resolve(repository.dirty),
    recentCommits: (limit: number): Promise<readonly CommitInfo[]> =>
      Promise.resolve(
        [{ commit: repository.commit, tree: repository.tree }, ...repository.history].slice(
          0,
          limit,
        ),
      ),
    changedPaths: (fromTree: string, toTree: string): Promise<readonly string[]> =>
      Promise.resolve(repository.changes[changeKey(fromTree, toTree)] ?? ["unknown/path.ts"]),
  };
}

/** An in-memory stamp store that records the order of its calls. */
export interface FakeStore extends StampStore {
  readonly stamps: Map<string, string>;
  readonly logs: Map<string, string>;
  readonly calls: string[];
}

export function createFakeStore(): FakeStore {
  const stamps = new Map<string, string>();
  const logs = new Map<string, string>();
  const calls: string[] = [];
  return {
    stamps,
    logs,
    calls,
    read: (treeHash: string): Promise<string | undefined> => Promise.resolve(stamps.get(treeHash)),
    write: (treeHash: string, content: string): Promise<void> => {
      calls.push(`write:${treeHash}`);
      stamps.set(treeHash, content);
      return Promise.resolve();
    },
    writeLog: (fileName: string, content: string): Promise<string> => {
      logs.set(fileName, content);
      return Promise.resolve(`.verify-gate/logs/${fileName}`);
    },
  };
}

/** A valid stamp for a tree, with all three commands passed. */
export function createStamp(treeHash: string, overrides: Partial<Stamp> = {}): Stamp {
  return {
    version: STAMP_VERSION,
    treeHash,
    commit: COMMIT_1,
    startedAt: "2026-10-15T10:00:00.000Z",
    finishedAt: "2026-10-15T10:03:00.000Z",
    commands: ["verify", "e2e", "e2e:visual"].map((name) => ({
      name,
      command: `pnpm ${name}`,
      exitCode: 0,
      durationMs: 60_000,
      logPath: `.verify-gate/logs/${name}.log`,
    })),
    ...overrides,
  };
}

export function stampText(treeHash: string, overrides: Partial<Stamp> = {}): string {
  return serializeStamp(createStamp(treeHash, overrides));
}

/** Records when each command starts and ends, and lets a test decide when it finishes. */
export interface FakeRunner {
  readonly started: string[];
  readonly finished: string[];
  /** `start:<name>` and `end:<name>` in the order they happened. */
  readonly events: string[];
  readonly run: (command: GateCommand, signal: AbortSignal) => Promise<ProcessOutcome>;
}

/** A runner whose commands finish after a microtask with the exit code the test chose. */
export function createFakeRunner(
  exitCodes: Readonly<Record<string, number>> = {},
  rejectNames: readonly string[] = [],
): FakeRunner {
  const started: string[] = [];
  const finished: string[] = [];
  const events: string[] = [];
  return {
    started,
    finished,
    events,
    run: async (command: GateCommand): Promise<ProcessOutcome> => {
      started.push(command.name);
      events.push(`start:${command.name}`);
      await Promise.resolve();
      await Promise.resolve();
      finished.push(command.name);
      events.push(`end:${command.name}`);
      if (rejectNames.includes(command.name)) {
        throw new Error("spawn failed");
      }
      return {
        exitCode: exitCodes[command.name] ?? 0,
        output: `output of ${command.name}\n`,
        stopped: false,
      };
    },
  };
}

/** A runner whose commands end only when the test finishes them or the gate stops them. */
export interface ControlledRunner {
  readonly run: (command: GateCommand, signal: AbortSignal) => Promise<ProcessOutcome>;
  /** `start:<name>`, `end:<name>` and `stop:<name>` in the order they happened. */
  readonly events: string[];
  /** The commands as started, with their environment and cleanup. */
  readonly commands: GateCommand[];
  /** Names that are running now. */
  running(): readonly string[];
  /** Ends a running command on its own with an exit code. */
  finish(name: string, exitCode: number): void;
  /** Resolves when every given command has started. */
  whenStarted(...names: readonly string[]): Promise<void>;
}

/**
 * A runner for the stop path: nothing ends by itself. A command ends when `finish` is called, or,
 * after its abort signal fires, with `stopped: true` and the output it had so far.
 */
export function createControlledRunner(): ControlledRunner {
  const events: string[] = [];
  const commands: GateCommand[] = [];
  const endings = new Map<string, (outcome: ProcessOutcome) => void>();
  const startWaiters: (() => void)[] = [];
  const startedNames = new Set<string>();
  return {
    events,
    commands,
    running: (): readonly string[] => [...endings.keys()],
    finish: (name: string, exitCode: number): void => {
      const end = endings.get(name);
      if (end === undefined) {
        throw new Error(`${name} is not running`);
      }
      end({ exitCode, output: `output of ${name}\n`, stopped: false });
    },
    whenStarted: (...names: readonly string[]): Promise<void> =>
      new Promise<void>((resolve) => {
        const check = (): void => {
          if (names.every((name) => startedNames.has(name))) {
            resolve();
          }
        };
        startWaiters.push(check);
        check();
      }),
    run: (command: GateCommand, signal: AbortSignal): Promise<ProcessOutcome> =>
      new Promise<ProcessOutcome>((resolve) => {
        commands.push(command);
        events.push(`start:${command.name}`);
        startedNames.add(command.name);
        const end = (outcome: ProcessOutcome): void => {
          endings.delete(command.name);
          events.push(`${outcome.stopped ? "stop" : "end"}:${command.name}`);
          resolve(outcome);
        };
        endings.set(command.name, end);
        const onAbort = (): void => {
          if (endings.has(command.name)) {
            end({ exitCode: 143, output: `partial output of ${command.name}\n`, stopped: true });
          }
        };
        if (signal.aborted) {
          onAbort();
        } else {
          signal.addEventListener("abort", onAbort, { once: true });
        }
        for (const waiter of startWaiters) {
          waiter();
        }
      }),
  };
}

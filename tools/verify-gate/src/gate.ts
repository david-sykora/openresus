import { formatBlock, formatSummary, passed } from "./format.js";
import { serializeStamp, STAMP_VERSION } from "./stamp.js";

import type { CommandResult, CommandStatus } from "./format.js";
import type {
  Clock,
  CommandRunner,
  GateCommand,
  GitPort,
  ProcessOutcome,
  StampStore,
  WriteText,
} from "./ports.js";
import type { Stamp } from "./stamp.js";

/** Exit code when a command failed or no stamp could be written. */
export const EXIT_FAILED = 1;
/** Exit code when the gate refused to start or was given bad arguments. */
export const EXIT_REFUSED = 2;

const VERIFY: GateCommand = { name: "verify", pnpmArguments: ["verify"] };
const E2E: GateCommand = { name: "e2e", pnpmArguments: ["e2e"] };
/** Variable of `e2e/docker/visual.sh` that names the container of the run. */
const CONTAINER_NAME_VARIABLE = "E2E_VISUAL_CONTAINER_NAME";
const TREE_PREFIX_LENGTH = 12;
const EXIT_COULD_NOT_RUN = 127;

/** Everything the gate needs from the outside. */
export interface GateDeps {
  readonly git: GitPort;
  readonly store: StampStore;
  readonly runCommand: CommandRunner;
  readonly clock: Clock;
  readonly write: WriteText;
  /** Aborted when the gate is interrupted; all commands are stopped and no stamp is written. */
  readonly signal: AbortSignal;
  /** Distinguishes this run from every other run on the machine (used in the container name). */
  readonly runId: string;
}

interface RunContext {
  readonly deps: GateDeps;
  readonly logPrefix: string;
}

/**
 * The visual run gets a container name of its own, so a stopped gate removes exactly this
 * container by name and never touches the container of another run.
 */
function visualCommand(runId: string): GateCommand {
  const containerName = `openresus-visual-${runId}`;
  return {
    name: "e2e:visual",
    pnpmArguments: ["e2e:visual"],
    environment: { [CONTAINER_NAME_VARIABLE]: containerName },
    stopCleanup: ["docker", "rm", "--force", containerName],
  };
}

function statusOf(outcome: ProcessOutcome): CommandStatus {
  if (outcome.stopped) {
    return "stopped";
  }
  return outcome.exitCode === 0 ? "passed" : "failed";
}

async function runOne(
  command: GateCommand,
  signal: AbortSignal,
  context: RunContext,
): Promise<CommandResult> {
  const { deps, logPrefix } = context;
  const started = deps.clock.nowMs();
  let outcome: ProcessOutcome;
  try {
    outcome = await deps.runCommand(command, signal);
  } catch (error: unknown) {
    // A command that cannot start counts as failed; the reason goes to its log.
    const message = error instanceof Error ? error.message : "unknown error";
    outcome = {
      exitCode: EXIT_COULD_NOT_RUN,
      output: `could not run: ${message}\n`,
      stopped: false,
    };
  }
  const durationMs = deps.clock.nowMs() - started;
  const logPath = await deps.store.writeLog(
    `${logPrefix}-${command.name.replace(":", "-")}.log`,
    outcome.output,
  );
  const result: CommandResult = {
    name: command.name,
    status: statusOf(outcome),
    command: `pnpm ${command.pnpmArguments.join(" ")}`,
    exitCode: outcome.exitCode,
    durationMs,
    logPath,
    output: outcome.output,
  };
  deps.write(formatBlock(result));
  return result;
}

/**
 * Runs the commands at the same time. When one fails, the others are stopped at once;
 * an interrupt of the gate stops all of them the same way. Resolves when every command
 * has ended, in the order of `commands`.
 */
async function runTogether(
  commands: readonly GateCommand[],
  context: RunContext,
): Promise<readonly CommandResult[]> {
  const { signal } = context.deps;
  const controllers = commands.map(() => new AbortController());
  const stopAll = (): void => {
    for (const controller of controllers) {
      controller.abort();
    }
  };
  if (signal.aborted) {
    stopAll();
  } else {
    signal.addEventListener("abort", stopAll, { once: true });
  }
  try {
    return await Promise.all(
      commands.map(async (command, index) => {
        const own = controllers.at(index)?.signal ?? signal;
        const result = await runOne(command, own, context);
        if (result.status === "failed") {
          // The others cannot change the verdict any more: stop them instead of waiting.
          controllers.forEach((controller, other) => {
            if (other !== index) {
              controller.abort();
            }
          });
        }
        return result;
      }),
    );
  } finally {
    signal.removeEventListener("abort", stopAll);
  }
}

/** Why no stamp may be written, or `undefined` when the run is stampable. */
async function stampBlocker(
  deps: GateDeps,
  results: readonly CommandResult[],
  treeHash: string,
): Promise<string | undefined> {
  if (deps.signal.aborted) {
    return "the run was interrupted";
  }
  if (!results.every(passed)) {
    return results.some((result) => result.status === "failed")
      ? "a command failed"
      : "a command was stopped";
  }
  const [tree, dirty] = await Promise.all([deps.git.headTree(), deps.git.dirtyPaths()]);
  if (tree !== treeHash) {
    return "the tree changed during the run (HEAD moved)";
  }
  if (dirty.length > 0) {
    return `the working tree changed during the run: ${dirty.join(", ")}`;
  }
  return undefined;
}

/**
 * `pnpm gate`: refuses a dirty tree, runs `pnpm verify`, `pnpm e2e`
 * and `pnpm e2e:visual` at the same time, stops the others as soon as one fails, writes each
 * output to a log and, only when all three passed and the tree is unchanged, a stamp keyed by the
 * tree hash.
 *
 * @returns 0 when all commands passed and the stamp was written, {@link EXIT_FAILED} otherwise,
 * {@link EXIT_REFUSED} when the working tree was not clean.
 */
export async function runGate(deps: GateDeps): Promise<number> {
  const dirty = await deps.git.dirtyPaths();
  if (dirty.length > 0) {
    deps.write(
      `gate: refused, the working tree is not clean. Commit or remove:\n${dirty.map((path) => `  ${path}`).join("\n")}\n`,
    );
    return EXIT_REFUSED;
  }
  const [treeHash, commit] = await Promise.all([deps.git.headTree(), deps.git.headCommit()]);
  const startedMs = deps.clock.nowMs();
  const context: RunContext = {
    deps,
    logPrefix: `${treeHash.slice(0, TREE_PREFIX_LENGTH)}-${String(startedMs)}`,
  };
  deps.write(`gate: commit ${commit}, tree ${treeHash}\n`);
  const results = await runTogether([VERIFY, E2E, visualCommand(deps.runId)], context);
  const finishedMs = deps.clock.nowMs();
  deps.write(formatSummary(results, finishedMs - startedMs));

  const blocker = await stampBlocker(deps, results, treeHash);
  if (blocker !== undefined) {
    deps.write(`gate: no stamp written: ${blocker}.\n`);
    return EXIT_FAILED;
  }
  const stamp: Stamp = {
    version: STAMP_VERSION,
    treeHash,
    commit,
    startedAt: new Date(startedMs).toISOString(),
    finishedAt: new Date(finishedMs).toISOString(),
    commands: results.map((result) => ({
      name: result.name,
      command: result.command,
      exitCode: result.exitCode,
      durationMs: result.durationMs,
      logPath: result.logPath,
    })),
  };
  await deps.store.write(treeHash, serializeStamp(stamp));
  deps.write(`gate: stamp written for tree ${treeHash}.\n`);
  return 0;
}

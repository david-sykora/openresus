import { SessionTimeMsSchema } from "@openresus/protocol";
import type {
  AckFailure,
  EventLogEntry,
  InstructorCommand,
  RunState,
  SessionTimeMs,
} from "@openresus/protocol";

import { rejection } from "./ack.js";

/** The instructor commands that move the run of a session. */
export type RunCommandType = "startRun" | "restartCycle" | "endRun" | "pauseRun" | "resumeRun";

interface RunCommandTag {
  readonly type: RunCommandType;
}

/** An instructor command that moves the run. */
export type RunCommand = Extract<InstructorCommand, RunCommandTag>;

const RUN_COMMAND_TYPES: ReadonlySet<string> = new Set<RunCommandType>([
  "startRun",
  "restartCycle",
  "endRun",
  "pauseRun",
  "resumeRun",
]);

/** The run of a session that nobody started: the phase every session begins in. */
export const PREPARATION_RUN: RunState = {
  phase: "preparation",
  startedAtMs: null,
  endedAtMs: null,
  cycleStartedAtMs: null,
  paused: false,
  pausedTotalMs: 0,
  pauseStartedAtMs: null,
};

/**
 * Tells whether an instructor command moves the run.
 *
 * @param command - A validated command.
 * @returns `true` for `startRun`, `restartCycle`, `endRun`, `pauseRun` and `resumeRun`.
 */
export function isRunCommand(command: InstructorCommand): command is RunCommand {
  return RUN_COMMAND_TYPES.has(command.type);
}

/** The run command each entry type of the run record stands for. */
const COMMAND_OF_ENTRY: ReadonlyMap<string, RunCommandType> = new Map<string, RunCommandType>([
  ["startRun", "startRun"],
  ["restartCycle", "restartCycle"],
  ["endRun", "endRun"],
  ["runPaused", "pauseRun"],
  ["runResumed", "resumeRun"],
]);

/**
 * Ends the pause that goes on: its length joins the paused time, and the cycle clock, which stood
 * still during the pause, moves forward by the same length (RP-01).
 */
function closePause(run: RunState, at: SessionTimeMs): RunState {
  if (run.pauseStartedAtMs === null) {
    return run;
  }
  const lengthMs = Math.max(0, at - run.pauseStartedAtMs);
  return {
    ...run,
    paused: false,
    pauseStartedAtMs: null,
    pausedTotalMs: run.pausedTotalMs + lengthMs,
    cycleStartedAtMs:
      run.cycleStartedAtMs === null
        ? null
        : SessionTimeMsSchema.parse(run.cycleStartedAtMs + lengthMs),
  };
}

/**
 * The run after an accepted run command: `startRun` starts the run and its first cycle,
 * `restartCycle` starts a new cycle (at the time a pause stands at, while paused), `pauseRun` and
 * `resumeRun` begin and end a pause, and `endRun` ends the run (and a pause that goes on).
 *
 * @param run - The run before the command.
 * @param type - The command; the caller has checked that the phase allows it.
 * @param at - The session time of the command.
 * @returns The run after the command.
 */
export function advanceRun(run: RunState, type: RunCommandType, at: SessionTimeMs): RunState {
  switch (type) {
    case "startRun":
      return { ...PREPARATION_RUN, phase: "running", startedAtMs: at, cycleStartedAtMs: at };
    case "restartCycle":
      return { ...run, cycleStartedAtMs: run.pauseStartedAtMs ?? at };
    case "pauseRun":
      return { ...run, paused: true, pauseStartedAtMs: at };
    case "resumeRun":
      return closePause(run, at);
    case "endRun":
      return { ...closePause(run, at), phase: "ended", endedAtMs: at };
  }
}

/**
 * Rebuilds the run from what the event log still knows: the newest `startRun`, `restartCycle` and
 * `endRun` entry and every `runPaused` and `runResumed` entry, replayed in `seq` order with the
 * rules of the commands (RP-08). Only commands that were accepted are logged, so the entries are
 * consistent: a run starts once, pauses and resumes alternate while it runs, its cycle restarts
 * only while it runs, and it ends once.
 *
 * @param entries - The newest entry of each run command type (see `latestRunEntries`) and all pause entries; other entries are ignored.
 * @returns The run; `preparation` when the log holds no `startRun`.
 */
export function rebuildRun(entries: readonly EventLogEntry[]): RunState {
  let run = PREPARATION_RUN;
  for (const entry of [...entries].sort((left, right) => left.seq - right.seq)) {
    const type = COMMAND_OF_ENTRY.get(entry.type);
    if (type !== undefined) {
      run = advanceRun(run, type, entry.sessionTimeMs);
    }
  }
  return run;
}

/** The run of one session, kept in memory (rebuilt from the event log when the session's runtime is created). */
export class SessionRun {
  private current: RunState;

  /**
   * @param initial - The run to start from; `preparation` when absent.
   */
  constructor(initial: RunState = PREPARATION_RUN) {
    this.current = initial;
  }

  /** @returns The run now. */
  state(): RunState {
    return this.current;
  }

  /**
   * Checks whether a run command is allowed in the current phase: `startRun` only in the
   * preparation, `pauseRun` only in a run that is not paused, `resumeRun` only in a paused run,
   * the other commands only in a running run.
   *
   * @param type - The command.
   * @returns `conflict` for a command in the wrong phase, otherwise `undefined`.
   */
  refusalFor(type: RunCommandType): AckFailure | undefined {
    const { phase, paused } = this.current;
    if (type === "startRun") {
      return phase === "preparation"
        ? undefined
        : rejection("conflict", "The run has already started");
    }
    if (phase !== "running") {
      return rejection("conflict", "The run is not running");
    }
    if (type === "pauseRun" && paused) {
      return rejection("conflict", "The run is already paused");
    }
    return type === "resumeRun" && !paused
      ? rejection("conflict", "The run is not paused")
      : undefined;
  }

  /**
   * Applies an accepted run command, see {@link advanceRun}.
   *
   * @param type - The command; the caller has checked {@link SessionRun.refusalFor}.
   * @param at - The session time of the command.
   * @returns The run after the command.
   */
  apply(type: RunCommandType, at: SessionTimeMs): RunState {
    this.current = advanceRun(this.current, type, at);
    return this.current;
  }
}

import { createMemo } from "solid-js";

import type { RunState } from "@openresus/protocol";
import { foldTimeline, pauseIntervals, pausedBetween } from "@openresus/timeline";
import type { PauseInterval } from "@openresus/timeline";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Accessor } from "solid-js";

/**
 * The run clock of the panel: the session time the run started at and its pauses. Every run
 * time the panel shows or sends leaves out paused time, like the key times of the Debriefing.
 */
export interface RunClock {
  /** Session time of `startRun`; `null` in preparation. */
  readonly startedAtMs: number | null;
  /** Session time the run ended at; `null` while it has not. */
  readonly endedAtMs: number | null;
  /** The pauses of the run in the order they began; an open pause has `endMs` `null`. */
  readonly pauses: readonly PauseInterval[];
}

/** A run that has not started. */
export const NO_RUN_CLOCK: RunClock = { startedAtMs: null, endedAtMs: null, pauses: [] };

/**
 * The run time at a session time, without paused time. An open pause counts up to `sessionMs`, so
 * while the run is paused the run time stands still at the start of the pause.
 *
 * @param clock - The run clock.
 * @param sessionMs - A session time.
 * @returns Milliseconds of run time; 0 before the run started or before `startedAtMs`.
 */
export function runMsAt(clock: RunClock, sessionMs: number): number {
  if (clock.startedAtMs === null || sessionMs <= clock.startedAtMs) {
    return 0;
  }
  return sessionMs - clock.startedAtMs - pausedBetween(clock.pauses, clock.startedAtMs, sessionMs);
}

/**
 * The session time at which a run time was reached: the inverse of {@link runMsAt} for a time
 * outside a pause. A run time reached only after an open pause lies at the start of that pause.
 *
 * @param clock - The run clock.
 * @param runMs - Milliseconds of run time.
 * @returns A session time; `runMs` itself in preparation.
 */
export function sessionMsAtRunMs(clock: RunClock, runMs: number): number {
  if (clock.startedAtMs === null) {
    return runMs;
  }
  let skipped = 0;
  for (const pause of clock.pauses) {
    const candidate = clock.startedAtMs + runMs + skipped;
    if (candidate <= pause.startMs) {
      break;
    }
    if (pause.endMs === null) {
      return pause.startMs;
    }
    skipped += pause.endMs - pause.startMs;
  }
  return clock.startedAtMs + runMs + skipped;
}

/** Which entry types carry a pause; the fold needs nothing else for the pauses. */
const PAUSE_TYPES: ReadonlySet<string> = new Set(["runPaused", "runResumed"]);

/**
 * The run clock of a client, kept up to date with the run state and the log.
 *
 * @param client - The instructor client.
 * @returns An accessor that changes with the run state and the pause entries of the log.
 */
export function createRunClock(client: InstructorSessionClient): Accessor<RunClock> {
  const pauseItems = createMemo(() =>
    foldTimeline(client.events().filter((entry) => PAUSE_TYPES.has(entry.type))),
  );
  return createMemo((): RunClock => {
    const run = client.sessionState()?.run;
    const startedAtMs = run?.startedAtMs ?? null;
    if (run === undefined || startedAtMs === null) {
      return NO_RUN_CLOCK;
    }
    return {
      startedAtMs,
      endedAtMs: run.endedAtMs,
      pauses: pauseIntervals(pauseItems(), run.endedAtMs),
    };
  });
}

/**
 * The run time the panel shows now, from the run state (RP-01): `now - startedAtMs -
 * pausedTotalMs`; while the run is paused it stands at `pauseStartedAtMs - startedAtMs -
 * pausedTotalMs`, and an ended run stops at `endedAtMs`.
 *
 * @param run - `session:state.run`.
 * @param nowMs - The current session time.
 * @returns Milliseconds of run time; 0 before the run started.
 */
export function runElapsedMs(run: RunState, nowMs: number): number {
  if (run.startedAtMs === null) {
    return 0;
  }
  const end = run.endedAtMs ?? run.pauseStartedAtMs ?? nowMs;
  return Math.max(0, end - run.startedAtMs - run.pausedTotalMs);
}

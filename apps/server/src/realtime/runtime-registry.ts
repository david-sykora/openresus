import type { Clock, WallClock } from "@openresus/kernel";
import type { ChecklistId, RunState, SessionId, ShockOutcome } from "@openresus/protocol";

import { SessionChecklist } from "./session-checklist.js";
import { SessionRun } from "./session-run.js";
import { SessionShockOutcome } from "./session-shock-outcome.js";
import { createSessionTime, createSimulationTime } from "./session-time.js";

import type {
  PacingCapture,
  PendingShockOutcome,
  RuntimeContext,
  RuntimeFactory,
  SessionRuntime,
} from "./session-runtime.js";
import type { SessionTime, SimulationTime } from "./session-time.js";

/** A session that has a runtime in this process. */
export interface ActiveSession {
  /** The session. */
  readonly sessionId: SessionId;
  /** The session's patient runtime. */
  readonly runtime: SessionRuntime;
  /** The session's time base. */
  readonly time: SessionTime;
  /** The time the patient runs on: the session time without the paused time of the run (RP-02). */
  readonly simulation: SimulationTime;
  /** The session's run (preparation, running, ended). */
  readonly run: SessionRun;
  /** The evaluation checklist selected for the run. */
  readonly checklist: SessionChecklist;
  /** The outcome the next shock applies. */
  readonly shockOutcome: SessionShockOutcome;
}

/** What the registry needs to know about a stored session. */
export interface RegistrySession {
  /** The session id. */
  readonly id: SessionId;
  /** The session's seed. */
  readonly seed: number;
  /** When the session was created, in milliseconds since the Unix epoch (session time 0). */
  readonly createdAtEpochMs: number;
  /** The largest session time in the session's event log, 0 for an empty log. */
  readonly loggedUntilMs: number;
  /** The run as the event log gives it; `preparation` when absent. */
  readonly run?: RunState;
  /** The checklist as the event log gives it; none when absent. */
  readonly checklistId?: ChecklistId | null;
  /** The outcome the next shock applies, as the event log gives it; none when absent. */
  readonly nextShockOutcome?: ShockOutcome | null;
  /** The pacing capture the event log ends with, as the event log gives it; none when absent. */
  readonly pacingCapture?: PacingCapture;
  /** The outcome that waits for the end of the isoelectric pause, as the event log gives it; none when absent. */
  readonly pendingShockOutcome?: PendingShockOutcome;
}

/** One runtime per active session. */
export interface SessionRuntimeRegistry {
  /**
   * Returns the session's runtime, creating it (and starting the session's
   * time base from its creation time and event log) on first use.
   *
   * @param session - The stored session.
   * @returns The active session.
   */
  acquire(session: RegistrySession): ActiveSession;

  /**
   * @param sessionId - The session.
   * @returns The active session, or `undefined` when it has no runtime.
   */
  find(sessionId: SessionId): ActiveSession | undefined;

  /**
   * @returns Every session that has a runtime.
   */
  list(): readonly ActiveSession[];

  /**
   * Disposes the session's runtime and forgets it. Does nothing for a session without one.
   *
   * @param sessionId - The session.
   */
  release(sessionId: SessionId): void;

  /** Disposes every runtime and forgets them all. */
  releaseAll(): void;
}

/** What {@link createRuntimeRegistry} needs. */
export interface RuntimeRegistryOptions {
  /** Monotonic time source of the sessions' time bases. */
  readonly clock: Clock;
  /** Wall clock that tells how old a session is when its time base starts. */
  readonly wallClock: WallClock;
  /** Creates the runtime of a session. */
  readonly createRuntime: RuntimeFactory;
}

/** What the runtime of a stored session starts from; a waiting shock outcome is moved to the simulation time. */
function runtimeContextOf(session: RegistrySession, simulation: SimulationTime): RuntimeContext {
  const { pacingCapture, pendingShockOutcome } = session;
  return {
    sessionId: session.id,
    seed: session.seed,
    time: simulation,
    ...(pacingCapture === undefined ? {} : { pacingCapture }),
    ...(pendingShockOutcome === undefined
      ? {}
      : {
          pendingShockOutcome: {
            outcome: pendingShockOutcome.outcome,
            dueAtMs: simulation.fromSessionTime(pendingShockOutcome.dueAtMs),
          },
        }),
  };
}

/**
 * Creates the registry that holds one runtime per active session.
 *
 * @param options - Clock and runtime factory.
 * @returns An empty registry.
 */
export function createRuntimeRegistry(options: RuntimeRegistryOptions): SessionRuntimeRegistry {
  const sessions = new Map<SessionId, ActiveSession>();
  const release = (sessionId: SessionId): void => {
    sessions.get(sessionId)?.runtime.dispose();
    sessions.delete(sessionId);
  };
  return {
    acquire: (session: RegistrySession): ActiveSession => {
      const known = sessions.get(session.id);
      if (known !== undefined) {
        return known;
      }
      const time = createSessionTime({
        clock: options.clock,
        wallClock: options.wallClock,
        createdAtEpochMs: session.createdAtEpochMs,
        loggedUntilMs: session.loggedUntilMs,
      });
      const run = new SessionRun(session.run);
      const simulation = createSimulationTime(time, () => run.state());
      const runtime = options.createRuntime(runtimeContextOf(session, simulation));
      const checklist = new SessionChecklist(session.checklistId ?? null);
      const shockOutcome = new SessionShockOutcome(session.nextShockOutcome ?? null);
      const active = {
        sessionId: session.id,
        runtime,
        time,
        simulation,
        run,
        checklist,
        shockOutcome,
      };
      sessions.set(session.id, active);
      return active;
    },
    find: (sessionId: SessionId): ActiveSession | undefined => sessions.get(sessionId),
    list: (): readonly ActiveSession[] => [...sessions.values()],
    release,
    releaseAll: (): void => {
      for (const sessionId of [...sessions.keys()]) {
        release(sessionId);
      }
    },
  };
}

import type { Clock, WallClock } from "@openresus/kernel";
import { SessionTimeMsSchema } from "@openresus/protocol";
import type { RunState, SessionTimeMs } from "@openresus/protocol";

/** The time base of one session: whole milliseconds since the session was created. */
export interface SessionTime {
  /**
   * @returns The current session time, a non-negative whole number of milliseconds.
   */
  now(): SessionTimeMs;
}

/** What {@link createSessionTime} needs. */
export interface SessionTimeOptions {
  /** Monotonic time source; after the start only differences of its readings are used. */
  readonly clock: Clock;
  /** Wall clock, read once to find out how old the session is. */
  readonly wallClock: WallClock;
  /** When the session was created, in milliseconds since the Unix epoch. */
  readonly createdAtEpochMs: number;
  /** The largest session time already in the session's event log, 0 for an empty log. */
  readonly loggedUntilMs: number;
}

/**
 * Starts the time base of a session. Session time 0 is the moment the
 * session was created, so the time survives a server restart: when the base
 * is created, its offset is computed once as the wall clock minus the creation
 * time, and from then on it advances with the monotonic clock (the wall clock
 * is not read again, so it cannot make the time jump). The offset is never
 * lower than the largest session time already in the event log, so the time
 * stays monotonic across restarts even if the wall clock moved back. All
 * devices and the instructor see the same base because the server is the only
 * place that defines it.
 *
 * @param options - Clocks, creation time and the log's latest time.
 * @returns The session time source; the value is rounded down to whole milliseconds.
 */
export function createSessionTime(options: SessionTimeOptions): SessionTime {
  const { clock, wallClock } = options;
  const startedAt = clock.now();
  const offsetMs = Math.max(
    wallClock.nowEpochMs() - options.createdAtEpochMs,
    options.loggedUntilMs,
    0,
  );
  return {
    now: (): SessionTimeMs =>
      SessionTimeMsSchema.parse(Math.floor(offsetMs + (clock.now() - startedAt))),
  };
}

/**
 * The time base of the simulated patient (RP-02): the session time without the paused time of the
 * run. It runs with the session time, stands still while the run is paused and continues from where
 * it stood when the run resumes; before the run starts it is the session time. It stays inside the
 * runtime: every time that reaches a client is converted back with {@link SimulationTime.toSessionTime}.
 */
export interface SimulationTime extends SessionTime {
  /**
   * Converts a session time of the moment into simulation time.
   *
   * @param sessionTimeMs - A session time at or after the start of the current stretch of the run,
   *   typically the time of a message that was just received.
   * @returns The simulation time of that moment; during a pause, the time the simulation stands at.
   */
  fromSessionTime(sessionTimeMs: number): SessionTimeMs;

  /**
   * Converts a simulation time (an anchor, the end of a trend) into the session time clients use:
   * the time plus the whole paused time of the run that is over (`pausedTotalMs`). A running pause
   * is not counted until it ends, so the values clients get stand still during it, and at the
   * resume every converted time moves by the length of the pause. The beat grids the devices draw
   * from the converted anchors are therefore the grids of the runtime, shifted as a whole.
   *
   * @param simulationTimeMs - A time on the simulation time base.
   * @returns The session time of that moment.
   */
  toSessionTime(simulationTimeMs: number): SessionTimeMs;
}

/**
 * Derives the simulation time from the session time and the run. The run is read at every call, so
 * a pause or a resume takes effect at once.
 *
 * @param time - The session's time base.
 * @param run - Gives the run now.
 * @returns The simulation time source.
 */
export function createSimulationTime(time: SessionTime, run: () => RunState): SimulationTime {
  const fromSessionTime = (sessionTimeMs: number): SessionTimeMs => {
    const { pauseStartedAtMs, pausedTotalMs } = run();
    const untilMs =
      pauseStartedAtMs === null ? sessionTimeMs : Math.min(sessionTimeMs, pauseStartedAtMs);
    return SessionTimeMsSchema.parse(Math.max(0, untilMs - pausedTotalMs));
  };
  const toSessionTime = (simulationTimeMs: number): SessionTimeMs =>
    SessionTimeMsSchema.parse(Math.round(simulationTimeMs + run().pausedTotalMs));
  return { now: (): SessionTimeMs => fromSessionTime(time.now()), fromSessionTime, toSessionTime };
}

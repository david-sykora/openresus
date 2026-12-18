import type { Clock, TimerHandle } from "@openresus/kernel";
import type { SessionId } from "@openresus/protocol";

import type { ScenarioRuntime } from "./scenario-runtime.js";

/** The scenario ticks at least this often: once per second of simulation time. */
export const SCENARIO_TICK_INTERVAL_MS = 1000;

/** A scenario runtime and the timer that ticks it. */
interface Attached {
  readonly runtime: ScenarioRuntime;
  readonly timer: TimerHandle;
}

/**
 * The scenario of every session that has one, in memory (it is rebuilt from the run record when a
 * session is activated). The timer of a scenario ticks it every second on the injected
 * clock, never on `Date.now`; the scenario reads the simulation time of its session, which stands
 * still while the run is paused.
 */
export class ScenarioStore {
  private readonly attached = new Map<SessionId, Attached>();

  /**
   * @param clock - The clock whose timers tick the scenarios.
   */
  constructor(private readonly clock: Clock) {}

  /**
   * @param sessionId - The session.
   * @returns Its scenario, or `undefined` when it has none (the manual mode).
   */
  find(sessionId: SessionId): ScenarioRuntime | undefined {
    return this.attached.get(sessionId)?.runtime;
  }

  /**
   * Gives a session a scenario and starts its timer; an earlier scenario of the session is dropped.
   *
   * @param sessionId - The session.
   * @param runtime - Its scenario.
   */
  attach(sessionId: SessionId, runtime: ScenarioRuntime): void {
    this.detach(sessionId);
    const timer = this.clock.setInterval(() => {
      runtime.tick("timer");
    }, SCENARIO_TICK_INTERVAL_MS);
    this.attached.set(sessionId, { runtime, timer });
  }

  /**
   * Takes the scenario away from a session and stops its timer. Does nothing for a session
   * without a scenario.
   *
   * @param sessionId - The session.
   */
  detach(sessionId: SessionId): void {
    const known = this.attached.get(sessionId);
    if (known !== undefined) {
      this.clock.clearInterval(known.timer);
      this.attached.delete(sessionId);
    }
  }

  /** Drops every scenario and stops every timer (the server closes). */
  detachAll(): void {
    for (const sessionId of [...this.attached.keys()]) {
      this.detach(sessionId);
    }
  }
}

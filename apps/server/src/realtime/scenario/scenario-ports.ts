import type {
  AckFailure,
  EventLogEntry,
  ScenarioProgress,
  SessionTimeMs,
  TextLocale,
} from "@openresus/protocol";
import type { ScenarioEffect, TickVitals } from "@openresus/scenario-engine";

/**
 * What a {@link ScenarioRuntime} needs from the session around it. The runtime holds the
 * rules; the ports are the edges: the clocks, the event log, the patient, and the sockets.
 */
export interface ScenarioPorts {
  /**
   * @returns The simulation time of the session: the session time without the paused time of the
   *   run, so it stands still while the run is paused. The time base of every input to the engine.
   */
  simulationNowMs(): number;

  /** @returns The session time, the time of the entries the runtime appends. */
  sessionNowMs(): SessionTimeMs;

  /** @returns The numeric vitals of the latest snapshot of the patient. */
  vitals(): TickVitals;

  /**
   * Appends an entry the runtime wrote to the event log of the session and tells the instructors
   * (`event:logged`). The entry is not given back to the runtime as an input: it is its own.
   *
   * @param entry - The entry; its `seq` is a placeholder.
   * @returns The stored entry with its `seq`.
   */
  append(entry: EventLogEntry): EventLogEntry;

  /**
   * Applies a patient command of a phase through the patient runtime.
   *
   * @param effect - The command.
   * @returns The failure when the patient runtime refused it; `undefined` when it was applied.
   */
  applyPatient(effect: ScenarioEffect): AckFailure | undefined;

  /** Publishes the patient now, so the devices see the new phase without waiting for the next tick. */
  republishPatient(): void;

  /** @returns The languages the instructors of the session use now; a language nobody uses is not in it. */
  locales(): readonly TextLocale[];

  /**
   * Sends `scenario:progress` to the instructors of the session that use a language.
   *
   * @param locale - The language of the instructors that get it.
   * @param progress - The view of the scenario in that language.
   * @param exceptSocketId - A socket that already has the view and is left out; none for everyone.
   */
  emitProgress(locale: TextLocale, progress: ScenarioProgress, exceptSocketId?: string): void;

  /** Sends `session:state` (with the small summary of the scenario) to everyone in the session. */
  emitState(): void;

  /**
   * Reports a failure the runtime cannot hand to a caller (a tick runs on a timer).
   *
   * @param error - The error.
   * @param message - Fixed message text.
   */
  reportProblem(error: unknown, message: string): void;
}

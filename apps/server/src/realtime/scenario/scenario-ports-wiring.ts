import { NUMERIC_VITAL_SHAPE } from "@openresus/protocol";
import type {
  AckFailure,
  EventLogEntry,
  ScenarioProgress,
  SessionTimeMs,
  TextLocale,
  Vitals,
} from "@openresus/protocol";
import type { ScenarioEffect, TickVitals } from "@openresus/scenario-engine";

import { emitEventLogged, emitScenarioProgress, emitSessionState } from "../broadcast.js";

import type { GatewayContext } from "../gateway-context.js";
import type { ActiveSession } from "../runtime-registry.js";
import type { ScenarioPorts } from "./scenario-ports.js";

const NUMERIC_VITAL_NAMES: readonly string[] = Object.keys(NUMERIC_VITAL_SHAPE);

/** The numeric vitals of a snapshot by name. */
function numericVitalsOf(vitals: Vitals): TickVitals {
  return Object.fromEntries(
    NUMERIC_VITAL_NAMES.map((name): [string, number | null] => {
      const value: unknown = Reflect.get(vitals, name);
      return [name, typeof value === "number" ? value : null];
    }),
  );
}

/**
 * The ports of the scenario of one session: the clocks of the session, its event log and
 * patient, and the sockets of its room.
 *
 * @param context - The gateway.
 * @param active - The session's runtime and time base.
 * @returns The ports.
 */
export function createScenarioPorts(context: GatewayContext, active: ActiveSession): ScenarioPorts {
  const { sessionId } = active;
  return {
    simulationNowMs: (): number => active.simulation.now(),
    sessionNowMs: (): SessionTimeMs => active.time.now(),
    vitals: (): TickVitals => numericVitalsOf(active.runtime.snapshot().vitals),
    append: (entry: EventLogEntry): EventLogEntry => {
      // A server entry like `sessionStarted`: it is not activity of a client, so the session is not touched.
      const stored = context.storage.eventLog.append(sessionId, entry);
      emitEventLogged(context, sessionId, stored);
      return stored;
    },
    applyPatient: (effect: ScenarioEffect): AckFailure | undefined => {
      const result = active.runtime.handleInstructorCommand(effect);
      return result.ok ? undefined : result;
    },
    republishPatient: (): void => {
      active.runtime.republish();
    },
    locales: (): readonly TextLocale[] => context.presence.instructorLocales(sessionId),
    emitProgress: (
      locale: TextLocale,
      progress: ScenarioProgress,
      exceptSocketId?: string,
    ): void => {
      emitScenarioProgress(context, sessionId, locale, progress, exceptSocketId);
    },
    emitState: (): void => {
      emitSessionState(context, sessionId);
    },
    reportProblem: (error: unknown, message: string): void => {
      context.logger.error({ err: error, event: "scenario" }, message);
    },
  };
}

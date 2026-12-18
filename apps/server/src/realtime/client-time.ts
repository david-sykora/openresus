import type { PatientSnapshot, PatientTrend } from "@openresus/protocol";

import type { SimulationTime } from "./session-time.js";

/**
 * The snapshot as clients get it (RP-02): the patient runs on the simulation time, which
 * stands still during a pause, but every time a client compares with the session clock is
 * on that clock: the anchors `rhythm.startedAtMs`, `respiration.startedAtMs` and
 * `ecgPathology.sinceMs`. `sessionTimeMs` stays the simulation time, so it is frozen while paused.
 *
 * @param simulation - The session's simulation time.
 * @param snapshot - A snapshot the runtime published.
 * @returns The snapshot with its anchors on the session time.
 */
export function snapshotForClients(
  simulation: SimulationTime,
  snapshot: PatientSnapshot,
): PatientSnapshot {
  return {
    ...snapshot,
    rhythm: {
      ...snapshot.rhythm,
      startedAtMs: simulation.toSessionTime(snapshot.rhythm.startedAtMs),
    },
    respiration: {
      ...snapshot.respiration,
      startedAtMs: simulation.toSessionTime(snapshot.respiration.startedAtMs),
    },
    ecgPathology: {
      ...snapshot.ecgPathology,
      sinceMs: simulation.toSessionTime(snapshot.ecgPathology.sinceMs),
    },
  };
}

/**
 * The trends as clients get them: the end of each trend on the session time.
 *
 * @param simulation - The session's simulation time.
 * @param trends - The trends the runtime reports.
 * @returns The trends with `endsAtMs` on the session time.
 */
export function trendsForClients(
  simulation: SimulationTime,
  trends: readonly PatientTrend[],
): readonly PatientTrend[] {
  return trends.map((trend) => ({ ...trend, endsAtMs: simulation.toSessionTime(trend.endsAtMs) }));
}

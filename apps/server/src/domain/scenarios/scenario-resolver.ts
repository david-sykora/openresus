import type { ScenarioId, SessionId } from "@openresus/protocol";
import { findBuiltinScenario, parseImportedDefinition } from "@openresus/scenario-engine";
import type { ScenarioDefinition } from "@openresus/scenario-engine";

import type { EventLogRepository } from "../../storage/index.js";

/** The part of the event log the resolver reads. */
export type ImportedScenarioReader = Pick<EventLogRepository, "latestScenarioImport">;

/**
 * Finds a scenario of a session by its id (SI-09): a built-in scenario, else the definition of the
 * newest `scenarioImported` entry of the session with that id. Every place that finds a scenario
 * by id asks this function, so an imported scenario behaves like a built-in one everywhere.
 *
 * @param reader - The event log of the sessions.
 * @param sessionId - The session whose imports count.
 * @param scenarioId - The scenario id.
 * @returns The definition; `undefined` when the id is no built-in scenario and the session never
 *   imported it, or when the stored definition is not a valid scenario file.
 */
export function resolveScenario(
  reader: ImportedScenarioReader,
  sessionId: SessionId,
  scenarioId: ScenarioId | string,
): ScenarioDefinition | undefined {
  const builtin = findBuiltinScenario(scenarioId);
  if (builtin !== undefined) {
    return builtin;
  }
  const entry = reader.latestScenarioImport(sessionId, scenarioId);
  if (entry?.type !== "scenarioImported") {
    return undefined;
  }
  const definition = parseImportedDefinition(entry.payload.definition);
  return definition?.id === scenarioId ? definition : undefined;
}

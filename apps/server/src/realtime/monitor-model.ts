import type { AckFailure, DeviceId, ScenarioId } from "@openresus/protocol";
import { lockedDevicesOf } from "@openresus/scenario-engine";
import type { ScenarioDefinition } from "@openresus/scenario-engine";

import { rejection } from "./ack.js";

/** Finds the scenario of a session by its id: the built-in scenarios, and the imports of the session where the caller knows them (SI-09). */
export type ScenarioLookup = (scenarioId: ScenarioId) => ScenarioDefinition | undefined;

/**
 * Refuses the join of a model that cannot run the scenario the session has (`scenarioNeedsMonitor`,
 * MP-06). The scenario stays; nothing is stored for the refused device. A session without a scenario,
 * or with a stored scenario that the lookup does not find, refuses no model.
 *
 * @param scenarioId - The scenario of the session, `null` for none; whatever its status.
 * @param deviceId - The model of the joining device.
 * @param lookup - Finds the scenario by its id. The gateway passes the resolver of the session,
 *   which also finds its imports (SI-09); a caller without a session passes `findBuiltinScenario`.
 * @returns The refusal, or `undefined` when the model can run the scenario or there is none.
 */
export function joinLockRefusal(
  scenarioId: ScenarioId | null,
  deviceId: DeviceId,
  lookup: ScenarioLookup,
): AckFailure | undefined {
  const definition = scenarioId === null ? undefined : lookup(scenarioId);
  return definition !== undefined && lockedDevicesOf(definition, [deviceId]).length > 0
    ? rejection("scenarioNeedsMonitor", "The scenario of the session needs a model with therapy")
    : undefined;
}

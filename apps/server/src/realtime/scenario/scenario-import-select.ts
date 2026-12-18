import { importedPayloadOf } from "../../domain/scenarios/scenario-import.js";
import { buildEntry } from "../event-entry.js";
import { activateSession } from "../session-activation.js";
import { commitSelection, lacksMonitor } from "./scenario-select.js";

import type { ImportReady } from "../../domain/scenarios/scenario-import.js";
import type { SessionRecord } from "../../storage/index.js";
import type { GatewayContext } from "../gateway-context.js";
import type { JoinedInstructor } from "../socket-types.js";

/** Why a file that can be imported is not selected (SI-07). */
export type ImportRefusal = "wrongPhase" | "unsupportedMonitor";

/** The outcome of the selection of an imported scenario: selected, or why not (nothing is stored then). */
export interface ImportSelection {
  readonly refusal?: ImportRefusal;
}

/** What the REST layer asks of the gateway (SI-07, SI-08). */
export interface ScenarioImportPort {
  /**
   * Stores an imported scenario in the run record and selects it, as `selectScenario` selects a
   * scenario of the list.
   *
   * @param record - The stored session of the instructor.
   * @param ready - The checked file.
   * @param fileName - The name the client sent.
   * @returns `{}` when the scenario is selected, else the refusal.
   */
  select(record: SessionRecord, ready: ImportReady, fileName: string): ImportSelection;
}

/**
 * Imports a scenario into a session (SI-07, SI-08): only in the preparation and only when a
 * connected monitor can run it (the checks of `selectScenario`, in this order). `scenarioImported`,
 * `scenarioSelected` and `selectChecklist` are then written in one transaction, in this order,
 * the patient takes the first phase and the instructors get `scenario:progress`, `session:state`
 * and `event:logged`. The runtime of the session is created when no instructor has joined yet.
 *
 * @param context - The gateway.
 * @param record - The stored session of the instructor.
 * @param ready - The checked file.
 * @param fileName - The name the client sent.
 * @returns `{}` when the scenario is selected, else the refusal; nothing is stored or logged for a refusal.
 */
export function selectImportedScenario(
  context: GatewayContext,
  record: SessionRecord,
  ready: ImportReady,
  fileName: string,
): ImportSelection {
  const active = activateSession(context, record);
  if (active.run.state().phase !== "preparation") {
    return { refusal: "wrongPhase" };
  }
  if (lacksMonitor(context, record.id, ready.definition)) {
    return { refusal: "unsupportedMonitor" };
  }
  const instructor: JoinedInstructor = { role: "instructor", sessionId: record.id, active };
  const imported = buildEntry(
    { sessionTimeMs: active.time.now() },
    "instructor",
    "scenarioImported",
    importedPayloadOf(ready, fileName),
  );
  commitSelection(context, instructor, ready.definition, [imported]);
  return {};
}

/**
 * The port of the REST layer to the gateway.
 *
 * @param context - The gateway.
 * @returns The port.
 */
export function createScenarioImportPort(context: GatewayContext): ScenarioImportPort {
  return {
    select: (record: SessionRecord, ready: ImportReady, fileName: string): ImportSelection =>
      selectImportedScenario(context, record, ready, fileName),
  };
}

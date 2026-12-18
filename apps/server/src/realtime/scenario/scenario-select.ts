import { ChecklistIdSchema } from "@openresus/protocol";
import type {
  ChecklistId,
  DeviceId,
  EventLogEntry,
  ScenarioId,
  SessionId,
} from "@openresus/protocol";
import { compileChecklist, initialState, unsupportedActions } from "@openresus/scenario-engine";
import type { ScenarioDefinition } from "@openresus/scenario-engine";

import { resolveScenario } from "../../domain/scenarios/scenario-resolver.js";
import { entriesAfter } from "../../runtime/post-shock-restart.js";
import { rejection } from "../ack.js";
import { emitEventLogged, emitSessionState } from "../broadcast.js";
import { checklistSelectedEntry } from "../event-entry.js";
import { scenarioSelectedLogEntry } from "./scenario-log-entries.js";
import { createScenarioPorts } from "./scenario-ports-wiring.js";
import { refusalAck } from "./scenario-refusal.js";
import { ScenarioRuntime } from "./scenario-runtime.js";

import type { AckReply, AckSuccessReply } from "../ack.js";
import type { GatewayContext } from "../gateway-context.js";
import type { JoinedInstructor } from "../socket-types.js";

const ACCEPTED: AckSuccessReply = { ok: true };

/** The models of the joined, not removed devices of the session that have a connected socket (MP-04). */
function connectedMonitorModels(
  context: GatewayContext,
  sessionId: SessionId,
): readonly DeviceId[] {
  return context.storage.sessionDevices
    .listBySession(sessionId)
    .filter((device) => context.presence.isDeviceConnected(sessionId, device.deviceInstanceId))
    .map((device) => device.deviceId);
}

/** Clears the selection of the checklist in the run record and in the session, and forgets the scenario. */
function dropScenario(context: GatewayContext, instructor: JoinedInstructor): AckReply {
  const { sessionId, active } = instructor;
  if (context.scenarios.find(sessionId) === undefined) {
    return ACCEPTED;
  }
  const at = active.time.now();
  const stored = context.storage.transaction(() => {
    context.storage.sessions.setScenario(sessionId, null);
    return context.storage.eventLog.append(
      sessionId,
      checklistSelectedEntry({ sessionTimeMs: at }, null),
    );
  });
  emitEventLogged(context, sessionId, stored);
  context.scenarios.detach(sessionId);
  active.checklist.select(null);
  emitSessionState(context, sessionId);
  return ACCEPTED;
}

/**
 * Tells whether no connected monitor of the session can run a scenario (MP-04, `unsupportedMonitor`).
 * With no connected monitor every scenario can be run.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param definition - The scenario to select.
 * @returns `true` when the scenario must be refused.
 */
export function lacksMonitor(
  context: GatewayContext,
  sessionId: SessionId,
  definition: ScenarioDefinition,
): boolean {
  return unsupportedActions(definition, connectedMonitorModels(context, sessionId)).length > 0;
}

/**
 * Selects a scenario that was checked: compiles it into the checklist of the run, writes
 * `scenarioSelected` and `selectChecklist` (after the entries given first) and the scenario of the
 * session in one transaction, lets the patient take the first phase and attaches the runtime
 * (SI-08).
 *
 * @param context - The gateway.
 * @param instructor - The session and its runtime.
 * @param definition - The scenario to select.
 * @param leading - Entries that belong to the selection and are written before it in the same
 *   transaction (`scenarioImported`).
 */
export function commitSelection(
  context: GatewayContext,
  instructor: JoinedInstructor,
  definition: ScenarioDefinition,
  leading: readonly EventLogEntry[] = [],
): void {
  const { sessionId, active } = instructor;
  const checklist = compileChecklist(definition);
  const checklistId: ChecklistId = ChecklistIdSchema.parse(checklist.id);
  const at = active.time.now();
  const stored = context.storage.transaction(() => {
    context.storage.sessions.setScenario(sessionId, definition.id);
    return [
      ...leading.map((entry) => context.storage.eventLog.append(sessionId, entry)),
      context.storage.eventLog.append(
        sessionId,
        scenarioSelectedLogEntry(at, {
          scenarioId: definition.id,
          checklistId,
          title: definition.title,
        }),
      ),
      context.storage.eventLog.append(
        sessionId,
        checklistSelectedEntry({ sessionTimeMs: at }, checklistId),
      ),
    ];
  });
  for (const entry of stored) {
    emitEventLogged(context, sessionId, entry);
  }
  active.checklist.select(checklistId);
  const runtime = new ScenarioRuntime({
    definition,
    checklist,
    ports: createScenarioPorts(context, active),
    state: initialState(definition),
    entries: [...entriesAfter(context.storage.eventLog, sessionId, 0)],
  });
  context.scenarios.attach(sessionId, runtime);
  runtime.applyPhasePatient();
}

/**
 * `selectScenario` in the preparation: the scenario is compiled into the checklist of the
 * run (the run record gets `scenarioSelected` and `selectChecklist` with the compiled id, in one
 * transaction), the patient takes the first phase at once and the instructors get
 * `scenario:progress`. `null` drops the scenario: the checklist selection is cleared, the patient
 * keeps its values and no `scenarioEnded` is written. The scenario is a built-in one or one the
 * session imported (SI-09).
 *
 * @param context - The gateway.
 * @param instructor - The sender.
 * @param scenarioId - The scenario, or `null` for the manual mode.
 * @returns `wrongPhase` (as a conflict) once the run has started, `notFound` for an unknown id,
 *   `unsupportedMonitor` (a conflict) when no connected monitor can send every action the scenario
 *   waits for (MP-04); nothing is stored or logged then. With no connected monitor every scenario
 *   is accepted.
 */
export function selectScenario(
  context: GatewayContext,
  instructor: JoinedInstructor,
  scenarioId: ScenarioId | null,
): AckReply {
  const { sessionId, active } = instructor;
  if (active.run.state().phase !== "preparation") {
    return refusalAck("wrongPhase");
  }
  if (scenarioId === null) {
    return dropScenario(context, instructor);
  }
  const definition = resolveScenario(context.storage.eventLog, sessionId, scenarioId);
  if (definition === undefined) {
    return rejection("notFound", "Unknown scenario");
  }
  if (lacksMonitor(context, sessionId, definition)) {
    return refusalAck("unsupportedMonitor");
  }
  commitSelection(context, instructor, definition);
  return ACCEPTED;
}

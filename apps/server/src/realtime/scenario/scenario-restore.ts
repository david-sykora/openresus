import type { EventLogEntry, SessionId } from "@openresus/protocol";
import { compileChecklist, replay } from "@openresus/scenario-engine";
import { foldTimeline } from "@openresus/timeline";

import { resolveScenario } from "../../domain/scenarios/scenario-resolver.js";
import { entriesAfter } from "../../runtime/post-shock-restart.js";
import { createScenarioPorts } from "./scenario-ports-wiring.js";
import { ScenarioRuntime } from "./scenario-runtime.js";

import type { GatewayContext } from "../gateway-context.js";
import type { ActiveSession } from "../runtime-registry.js";

/** An entry of the event log of one type. */
interface EntryTagged<TType extends EventLogEntry["type"]> {
  readonly type: TType;
}

type EntryOfType<TType extends EventLogEntry["type"]> = Extract<EventLogEntry, EntryTagged<TType>>;

/** The `scenarioSelected` entry that is still in force: its checklist is the one selected last. */
function selectedScenarioEntry(
  context: GatewayContext,
  sessionId: SessionId,
): EntryOfType<"scenarioSelected"> | undefined {
  const { eventLog } = context.storage;
  const selected = eventLog.latestEntryOfType(sessionId, "scenarioSelected");
  const checklistEntry = eventLog.latestEntryOfType(sessionId, "selectChecklist");
  return selected?.type === "scenarioSelected" &&
    checklistEntry?.type === "selectChecklist" &&
    checklistEntry.payload.checklistId === selected.payload.checklistId
    ? selected
    : undefined;
}

/**
 * Rebuilds the scenario of a session from its run record when the session is activated:
 * the newest `scenarioSelected` entry names the scenario, and it counts while the newest
 * `selectChecklist` entry still names its checklist (`selectScenario null` clears that
 * selection). The `EngineState` is the `replay` of the stored items, with the start of the run as
 * the place of the start of the scenario on the time base of the simulation. The patient of a
 * restarted session starts from the initial patient, so the patient of the current phase is
 * applied again, without an entry.
 *
 * The scenario is a built-in one or one the session imported (SI-09, SI-10).
 *
 * @param context - The gateway.
 * @param active - The activated session.
 */
export function restoreScenario(context: GatewayContext, active: ActiveSession): void {
  const { eventLog } = context.storage;
  const { sessionId } = active;
  const selected = selectedScenarioEntry(context, sessionId);
  if (selected === undefined) {
    return;
  }
  const definition = resolveScenario(eventLog, sessionId, selected.payload.scenarioId);
  const checklist = definition === undefined ? undefined : compileChecklist(definition);
  if (definition === undefined || checklist?.id !== selected.payload.checklistId) {
    // The scenario file changed since the run record was written (or its import is unreadable): it cannot be played again.
    context.logger.error(
      { err: new Error("unknown scenario version"), event: "scenario" },
      "the scenario of the session is not among the built-in scenarios of this version",
    );
    return;
  }
  const entries = [...entriesAfter(eventLog, sessionId, 0)];
  const runtime = new ScenarioRuntime({
    definition,
    checklist,
    ports: createScenarioPorts(context, active),
    state: replay(
      definition,
      checklist,
      foldTimeline(entries),
      active.run.state().startedAtMs ?? 0,
    ),
    entries,
  });
  context.scenarios.attach(sessionId, runtime);
  runtime.restorePhasePatient();
  runtime.markSent();
}

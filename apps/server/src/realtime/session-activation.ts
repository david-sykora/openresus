import { rebuildPacingCapture } from "../runtime/pacing-capture.js";
import { entriesAfter, rebuildPendingShockOutcome } from "../runtime/post-shock-restart.js";
import { emitEventLogged, emitSnapshot, emitTrends } from "./broadcast.js";
import { snapshotForClients, trendsForClients } from "./client-time.js";
import { pacingCaptureChangedEntry } from "./event-entry.js";
import { restoreScenario } from "./scenario/scenario-restore.js";
import { rebuildChecklistId } from "./session-checklist.js";
import { rebuildRun } from "./session-run.js";
import { rebuildNextShockOutcome } from "./session-shock-outcome.js";

import type { SessionRecord } from "../storage/index.js";
import type { GatewayContext } from "./gateway-context.js";
import type { ActiveSession } from "./runtime-registry.js";

/**
 * Returns the runtime of a session, creating it on first use and connecting
 * it to the broadcast: every snapshot it publishes goes to the session's room,
 * and every change of the active trends goes to the instructors.
 * The session's time base starts at its creation time and is never behind the
 * session's event log. Its run, its selected checklist, the armed shock outcome and the pacing capture are
 * rebuilt from the event log (RP-08, the paused time of the run included), and so is an outcome
 * that waits for the end of the
 * isoelectric pause. Every change of the pacing capture is appended to the
 * event log as a server entry and sent to the instructors. The scenario of the session is
 * rebuilt by replaying the run record, and every snapshot the patient publishes ticks it.
 *
 * @param context - The gateway.
 * @param session - The stored session.
 * @returns The active session.
 */
export function activateSession(context: GatewayContext, session: SessionRecord): ActiveSession {
  const known = context.registry.find(session.id);
  if (known !== undefined) {
    return known;
  }
  const pacingCapture = rebuildPacingCapture(
    context.storage.eventLog.latestEntryOfType(session.id, "pacingCaptureChanged"),
  );
  const { eventLog } = context.storage;
  const loggedUntilMs = eventLog.latestSessionTimeMs(session.id);
  const pendingShockOutcome = rebuildPendingShockOutcome(
    eventLog.latestEntryOfType(session.id, "shockOutcomeApplied"),
    loggedUntilMs,
    (afterSeq) => entriesAfter(eventLog, session.id, afterSeq),
  );
  const active = context.registry.acquire({
    id: session.id,
    seed: session.seed,
    createdAtEpochMs: Date.parse(session.createdAt),
    loggedUntilMs,
    run: rebuildRun([
      ...context.storage.eventLog.latestRunEntries(session.id),
      ...context.storage.eventLog.pauseEntries(session.id),
    ]),
    checklistId: rebuildChecklistId(
      context.storage.eventLog.latestEntryOfType(session.id, "selectChecklist"),
    ),
    nextShockOutcome: rebuildNextShockOutcome(
      context.storage.eventLog.latestEntryOfType(session.id, "setNextShockOutcome"),
      context.storage.eventLog.latestEntryOfType(session.id, "shockOutcomeApplied"),
    ),
    ...(pacingCapture === undefined ? {} : { pacingCapture }),
    ...(pendingShockOutcome === undefined ? {} : { pendingShockOutcome }),
  });
  active.runtime.subscribe((snapshot) => {
    emitSnapshot(context, session.id, snapshotForClients(active.simulation, snapshot));
  });
  active.runtime.subscribe(() => {
    // The scenario follows the vitals of the patient; a scenario that was selected later is found at call time.
    context.scenarios.find(session.id)?.tick("snapshot");
  });
  active.runtime.subscribeTrends((trends) => {
    emitTrends(context, session.id, trendsForClients(active.simulation, trends));
  });
  active.runtime.subscribeCapture((change) => {
    // A server entry like `sessionStarted`: it is not activity of a client, so the session is not touched.
    // The entry is written at the session time of the report, whatever the simulation time is.
    const { deviceInstanceId, captured, mechanical } = change;
    const stored = context.storage.eventLog.append(
      session.id,
      pacingCaptureChangedEntry(active.time.now(), { deviceInstanceId, captured, mechanical }),
    );
    emitEventLogged(context, session.id, stored);
    // The capture is an entry a task or a transition can wait for (`pacingCaptured`).
    context.scenarios.find(session.id)?.onEntry(stored);
  });
  restoreScenario(context, active);
  return active;
}

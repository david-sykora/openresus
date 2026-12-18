import type { EventLogEntry, ScenarioPatientCommand } from "@openresus/protocol";

import type { ScenarioEntry } from "./engine-types.js";

/**
 * The entry of the engine an event log entry is, when it is one of the seven the engine writes
 * (`scenarioSelected` is the server's and is not one of them).
 *
 * @param entry - An entry of the event log.
 * @returns The engine entry; `undefined` for any other entry.
 */
export function scenarioEntryOf(entry: EventLogEntry): ScenarioEntry | undefined {
  if (entry.type === "scenarioPhaseEntered") {
    return { type: entry.type, payload: entry.payload };
  }
  if (entry.type === "scenarioTransitionProposed") {
    return { type: entry.type, payload: entry.payload };
  }
  if (entry.type === "scenarioTransitionDismissed") {
    return { type: entry.type, payload: entry.payload };
  }
  if (entry.type === "scenarioModeChanged") {
    return { type: entry.type, payload: entry.payload };
  }
  if (entry.type === "scenarioPatientOverridden") {
    return { type: entry.type, payload: entry.payload };
  }
  if (entry.type === "scenarioPatientReapplied") {
    return { type: entry.type, payload: entry.payload };
  }
  return entry.type === "scenarioEnded" ? { type: entry.type, payload: entry.payload } : undefined;
}

/**
 * The patient command of the instructor an entry records, when it is one that marks the patient
 * as changed by hand. `setHemodynamics` is logged as `hemodynamicsChanged`. An entry of another
 * source (the effects of a phase are logged by the server) is never a manual change.
 *
 * @param entry - An entry of the event log.
 * @returns The command; `undefined` when the entry is not a manual change of the patient.
 */
export function manualPatientCommandOf(entry: EventLogEntry): ScenarioPatientCommand | undefined {
  if (entry.source !== "instructor") {
    return undefined;
  }
  if (entry.type === "hemodynamicsChanged") {
    return "setHemodynamics";
  }
  return entry.type === "setRhythm" || entry.type === "setVitals" || entry.type === "applyPreset"
    ? entry.type
    : undefined;
}

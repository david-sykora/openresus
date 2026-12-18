import type { PlannedAction } from "./run-plan.js";

/** The command of an action that starts, ends or steers the run, or `undefined` for another action. */
function runCommand(action: PlannedAction): unknown {
  if (action.kind === "startRun" || action.kind === "endRun") {
    return { type: action.kind };
  }
  if (action.kind === "askMode") {
    return { type: "setTransitionMode", mode: "ask" };
  }
  if (action.kind === "confirmTransition" || action.kind === "rejectTransition") {
    return { type: action.kind };
  }
  return action.kind === "fireTransition"
    ? { type: "fireTransition", transitionIndex: action.transitionIndex }
    : undefined;
}

/** The command of an action that changes the patient, or `undefined` for another action. */
function patientCommand(action: PlannedAction): unknown {
  if (action.kind === "cprOn" || action.kind === "cprOff") {
    return { type: "setFlags", flags: { cprInProgress: action.kind === "cprOn" } };
  }
  if (action.kind === "vitals") {
    return {
      type: "setVitals",
      vitals: { systolic: action.systolic, diastolic: action.diastolic },
      transitionMs: 0,
    };
  }
  return undefined;
}

/** The item of the event catalogue of an action that is an event without a dose. */
function eventItemOf(kind: "ivAccess" | "rosc" | "rhythmCheck"): string {
  if (kind === "rosc") {
    return "rosc";
  }
  return kind === "rhythmCheck" ? "rhythm-check" : "iv-access";
}

/** The command of an action that writes to the record of the run, or `undefined` for another action. */
function recordCommand(action: PlannedAction): unknown {
  if (action.kind === "drug") {
    return {
      type: "recordEvent",
      catalogueItemId: action.drug,
      doseText: action.doseText,
      route: "iv",
    };
  }
  if (action.kind === "ivAccess" || action.kind === "rosc" || action.kind === "rhythmCheck") {
    return { type: "recordEvent", catalogueItemId: eventItemOf(action.kind) };
  }
  return action.kind === "task"
    ? { type: "markCriterion", criterionId: action.taskId, mark: "met" }
    : undefined;
}

/**
 * The instructor command that plays an action of the plan, as the input of the protocol's
 * `InstructorCommandSchema`. A shock is not a command of the instructor: it is made on the
 * monitor, and the function returns `undefined` for it.
 */
export function plannedCommand(action: PlannedAction): unknown {
  return runCommand(action) ?? patientCommand(action) ?? recordCommand(action);
}

import { findBuiltinScenario } from "@openresus/scenario-engine";

import { LandingPicturesError } from "../src/landing-pictures-error.js";
import {
  debriefingViolations,
  devicePatientViolations,
  panelMomentViolations,
} from "../src/moment-checks.js";
import { RUN_PLAN, timesOf } from "../src/run-plan.js";
import { DEVICE_SCENARIO_ID, RUN_SCENARIO_ID } from "../src/scenes.js";

import type { InstructorConnection } from "../../../e2e/support/instructor-connection.js";
import type { PatientFacts, ScenarioLogFact } from "../src/moment-checks.js";

/** How far the time of a real shock may be from the plan, in milliseconds. */
const SHOCK_TOLERANCE_MS = 1_500;

/**
 * Checks the played run against the plan: the five shocks on the monitor, each within a
 * second and a half of its planned time, counted from the start of the run; the number of shocks is
 * the number the plan has.
 *
 * @throws {LandingPicturesError} When a shock is missing or off its time.
 */
export function verifyRun(instructor: InstructorConnection): void {
  const started = instructor.eventsOfType("startRun")[0]?.sessionTimeMs;
  if (started === undefined) {
    throw new LandingPicturesError("The run has no start in the log.");
  }
  const planned = timesOf(RUN_PLAN, "shock");
  const shocks = instructor.eventsOfType("defibrillate");
  if (shocks.length !== planned.length) {
    throw new LandingPicturesError(
      `${String(shocks.length)} shocks were logged, the plan has ${String(planned.length)}.`,
    );
  }
  planned.forEach((plannedMs, index) => {
    const actual = (shocks.at(index)?.sessionTimeMs ?? Infinity) - started;
    if (Math.abs(actual - plannedMs) > SHOCK_TOLERANCE_MS) {
      throw new LandingPicturesError(
        `Shock ${String(index + 1)} was at ${String(actual)} ms, the plan has ${String(plannedMs)} ms.`,
      );
    }
  });
}

/**
 * The patient of the latest snapshot as the checks read it.
 *
 * @throws {LandingPicturesError} Before the first snapshot.
 */
function patientFactsOf(instructor: InstructorConnection): PatientFacts {
  const snapshot = instructor.snapshot();
  if (snapshot === undefined) {
    throw new LandingPicturesError("The instructor has no snapshot of the patient.");
  }
  const { vitals } = snapshot;
  return {
    rhythmId: snapshot.rhythm.id,
    hr: vitals.hr,
    spo2: vitals.spo2,
    etco2: vitals.etco2,
    rr: vitals.rr,
    systolic: vitals.systolic,
    diastolic: vitals.diastolic,
    cprInProgress: snapshot.flags.cprInProgress,
  };
}

/** The scenario entries of the log in the order of the log. */
function scenarioLogOf(instructor: InstructorConnection): readonly ScenarioLogFact[] {
  return [
    ...instructor
      .eventsOfType("scenarioPhaseEntered")
      .map((entry): [number, ScenarioLogFact] => [
        entry.seq,
        { kind: "phaseEntered", phaseId: entry.payload.toPhaseId },
      ]),
    ...instructor
      .eventsOfType("scenarioTransitionProposed")
      .map((entry): [number, ScenarioLogFact] => [entry.seq, { kind: "proposed", phaseId: "" }]),
    ...instructor
      .eventsOfType("scenarioTransitionDismissed")
      .map((entry): [number, ScenarioLogFact] => [entry.seq, { kind: "dismissed", phaseId: "" }]),
  ]
    .sort(([first], [second]) => first - second)
    .map(([, fact]) => fact);
}

function builtin(id: string): NonNullable<ReturnType<typeof findBuiltinScenario>> {
  const scenario = findBuiltinScenario(id);
  if (scenario === undefined) {
    throw new LandingPicturesError(`The scenario ${id} is not built in.`);
  }
  return scenario;
}

function stopOn(what: string, violations: readonly string[]): void {
  if (violations.length > 0) {
    throw new LandingPicturesError(`${what}: ${violations.join("; ")}.`);
  }
}

/**
 * Stops the tool when the run is not where the panel pictures need it: the phase after the
 * second shock, coarse fibrillation, CPR running, no proposal that stands.
 *
 * @throws {LandingPicturesError} With the differences.
 */
export function verifyPanelMoment(instructor: InstructorConnection): void {
  stopOn(
    "The run at the panel moment is wrong",
    panelMomentViolations(
      patientFactsOf(instructor),
      scenarioLogOf(instructor),
      builtin(RUN_SCENARIO_ID),
    ),
  );
}

/**
 * Stops the tool when the patient of the device pictures is not the patient of the first phase of
 * `post-rosc-adult`.
 *
 * @throws {LandingPicturesError} With the differences.
 */
export function verifyDevicePatient(instructor: InstructorConnection): void {
  stopOn(
    "The patient of the device pictures is wrong",
    devicePatientViolations(patientFactsOf(instructor), builtin(DEVICE_SCENARIO_ID)),
  );
}

/**
 * Stops the tool when the debriefing is not the one the pictures need: every key tile filled
 * with the value of the plan and no removed device in the log.
 *
 * @param tiles - The text of each tile by its id.
 * @throws {LandingPicturesError} With the differences.
 */
export function verifyDebriefing(
  tiles: ReadonlyMap<string, string>,
  instructor: InstructorConnection,
): void {
  stopOn(
    "The debriefing is wrong",
    debriefingViolations(tiles, instructor.eventsOfType("removeDevice").length, RUN_PLAN),
  );
}

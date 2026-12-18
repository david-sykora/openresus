import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `sick-child-abcde` estimates the weight, works through the ABCDE, secures access and gives
 * the first bolus; after the reassessment and the second bolus the child stabilises, the paediatric
 * unit is pre-alerted and the child is handed over.
 */
const SICK_CHILD_ABCDE_GOOD: FixtureRun = {
  scenarioId: "sick-child-abcde",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(30), task: "weight-estimate" },
    { kind: "mark", atMs: s(60), task: "abcde-assessment" },
    { kind: "mark", atMs: s(80), task: "oxygen" },
    { kind: "mark", atMs: s(150), task: "access" },
    { kind: "mark", atMs: s(170), task: "glucose" },
    { kind: "mark", atMs: s(180), task: "temperature" },
    { kind: "mark", atMs: s(240), task: "fluid-bolus" },
    { kind: "tick", atMs: s(246) },
    { kind: "mark", atMs: s(300), task: "reassess" },
    { kind: "mark", atMs: s(320), task: "antibiotics" },
    { kind: "mark", atMs: s(420), task: "second-bolus" },
    { kind: "tick", atMs: s(426) },
    { kind: "mark", atMs: s(440), task: "fluid-plan" },
    { kind: "mark", atMs: s(460), task: "paediatric-unit-alert" },
    { kind: "mark", atMs: s(480), task: "temperature-care" },
    { kind: "mark", atMs: s(500), task: "monitoring" },
    { kind: "tick", atMs: s(506) },
  ],
  phasePath: ["first-assessment", "after-first-bolus", "stabilised", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `sick-child-abcde` gives oxygen but no fluid; the instructor lowers the pressure, the
 * child becomes bradycardic after 4 minutes, arrests in PEA after 3 more and ends in asystole.
 */
const SICK_CHILD_ABCDE_STRUGGLING: FixtureRun = {
  scenarioId: "sick-child-abcde",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(40), task: "oxygen" },
    { kind: "tick", atMs: s(60), vitals: { systolic: 60 } },
    { kind: "tick", atMs: s(180), vitals: { systolic: 60 } },
    { kind: "tick", atMs: s(300), vitals: { systolic: 60 } },
    { kind: "tick", atMs: s(306), vitals: { systolic: 60 } },
    { kind: "tick", atMs: s(486) },
    { kind: "tick", atMs: s(492) },
    { kind: "tick", atMs: s(792) },
    { kind: "tick", atMs: s(798) },
  ],
  phasePath: ["first-assessment", "bradycardia", "pea", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `sick-child-abcde`. */
export const SICK_CHILD_ABCDE_FIXTURE_RUNS: readonly FixtureRun[] = [
  SICK_CHILD_ABCDE_GOOD,
  SICK_CHILD_ABCDE_STRUGGLING,
];

import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `seizure-hypoglycaemia` protects the head, times the seizure, positions the airway
 * with oxygen, measures the glucose first, gives a benzodiazepine after five minutes of seizure and
 * IV glucose, which stops the seizure; the post-ictal patient is reassessed, the glucose rechecked,
 * he wakes up, eats and the team decides on the transport.
 */
const SEIZURE_HYPOGLYCAEMIA_GOOD: FixtureRun = {
  scenarioId: "seizure-hypoglycaemia",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(20), task: "scene-safety-head" },
    { kind: "mark", atMs: s(30), task: "seizure-timing" },
    { kind: "mark", atMs: s(50), task: "airway-oxygen" },
    { kind: "mark", atMs: s(90), task: "glucose-measure" },
    { kind: "mark", atMs: s(150), task: "iv-access" },
    { kind: "mark", atMs: s(200), task: "benzodiazepine" },
    { kind: "mark", atMs: s(240), task: "iv-glucose" },
    { kind: "tick", atMs: s(246) },
    { kind: "mark", atMs: s(270), task: "recovery-position" },
    { kind: "mark", atMs: s(300), task: "post-ictal-assessment" },
    { kind: "mark", atMs: s(360), task: "history-causes" },
    { kind: "mark", atMs: s(900), task: "glucose-recheck" },
    { kind: "tick", atMs: s(906) },
    { kind: "mark", atMs: s(960), task: "oral-carbohydrate" },
    { kind: "mark", atMs: s(990), task: "neuro-recheck" },
    { kind: "mark", atMs: s(1020), task: "transport-decision" },
    { kind: "tick", atMs: s(1026) },
  ],
  phasePath: ["active-seizure", "post-ictal", "awake", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `seizure-hypoglycaemia` protects the head and times the seizure but never measures
 * the glucose: after eight minutes the seizures continue, nothing is treated, a hypoxic PEA arrest
 * follows and becomes asystole.
 */
const SEIZURE_HYPOGLYCAEMIA_STRUGGLING: FixtureRun = {
  scenarioId: "seizure-hypoglycaemia",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "scene-safety-head" },
    { kind: "mark", atMs: s(40), task: "seizure-timing" },
    { kind: "tick", atMs: s(480) },
    { kind: "tick", atMs: s(486) },
    { kind: "tick", atMs: s(786) },
    { kind: "tick", atMs: s(792) },
    { kind: "tick", atMs: s(1092) },
    { kind: "tick", atMs: s(1098) },
  ],
  phasePath: ["active-seizure", "status-epilepticus", "pea-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `seizure-hypoglycaemia`. */
export const SEIZURE_HYPOGLYCAEMIA_FIXTURE_RUNS: readonly FixtureRun[] = [
  SEIZURE_HYPOGLYCAEMIA_GOOD,
  SEIZURE_HYPOGLYCAEMIA_STRUGGLING,
];

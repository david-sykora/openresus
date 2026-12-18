import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `head-injury` protects the spine, controls the airway and the ventilation and records
 * the GCS and the pupils within 5 minutes; it keeps the targets while the GCS falls to 7, packages the
 * patient with the head up, pre-alerts the neurosurgical centre and hands over.
 */
const HEAD_INJURY_GOOD: FixtureRun = {
  scenarioId: "head-injury",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(20), task: "cervical-spine" },
    { kind: "mark", atMs: s(40), task: "gcs-pupils" },
    { kind: "mark", atMs: s(60), task: "glucose" },
    { kind: "mark", atMs: s(80), task: "scalp-wound" },
    { kind: "mark", atMs: s(120), task: "airway-ventilation" },
    { kind: "tick", atMs: s(126) },
    { kind: "mark", atMs: s(150), task: "normocapnia" },
    { kind: "mark", atMs: s(170), task: "avoid-hypotension" },
    { kind: "mark", atMs: s(190), task: "head-elevation" },
    { kind: "mark", atMs: s(200), task: "drug-assisted-airway" },
    { kind: "mark", atMs: s(210), task: "analgesia-antiemetic" },
    { kind: "mark", atMs: s(300), task: "repeat-gcs-pupils" },
    { kind: "tick", atMs: s(306) },
    { kind: "mark", atMs: s(320), task: "destination-neurosurgery" },
    { kind: "mark", atMs: s(340), task: "neurosurgical-alert" },
    { kind: "mark", atMs: s(360), task: "hypothermia-prevention" },
    { kind: "mark", atMs: s(600), task: "en-route-checks" },
    { kind: "tick", atMs: s(606) },
  ],
  phasePath: ["primary-survey", "airway-secured", "packaged", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `head-injury` protects the spine and measures the glucose but never controls the
 * ventilation: after 5 minutes the patient herniates, the herniation is not treated and the patient
 * arrests in PEA, then asystole.
 */
const HEAD_INJURY_STRUGGLING: FixtureRun = {
  scenarioId: "head-injury",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "cervical-spine" },
    { kind: "mark", atMs: s(60), task: "glucose" },
    { kind: "tick", atMs: s(300) },
    { kind: "tick", atMs: s(306) },
    { kind: "tick", atMs: s(606) },
    { kind: "tick", atMs: s(612) },
    { kind: "tick", atMs: s(912) },
    { kind: "tick", atMs: s(918) },
  ],
  phasePath: ["primary-survey", "herniation", "pea-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `head-injury`. */
export const HEAD_INJURY_FIXTURE_RUNS: readonly FixtureRun[] = [
  HEAD_INJURY_GOOD,
  HEAD_INJURY_STRUGGLING,
];

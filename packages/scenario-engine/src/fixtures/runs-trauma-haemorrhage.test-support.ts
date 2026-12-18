import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `trauma-haemorrhage` stops the catastrophic bleeding, binds the pelvis and secures
 * access, gives tranexamic acid and small warmed boluses to a radial pulse, keeps the patient warm,
 * leaves the scene quickly, pre-alerts the trauma centre and hands over.
 */
const TRAUMA_HAEMORRHAGE_GOOD: FixtureRun = {
  scenarioId: "trauma-haemorrhage",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(20), task: "tourniquet" },
    { kind: "mark", atMs: s(40), task: "haemostatic-dressing" },
    { kind: "mark", atMs: s(60), task: "pelvic-binder" },
    { kind: "mark", atMs: s(80), task: "airway-oxygen" },
    { kind: "mark", atMs: s(100), task: "chest-check" },
    { kind: "mark", atMs: s(120), task: "vascular-access" },
    { kind: "tick", atMs: s(126) },
    { kind: "mark", atMs: s(140), task: "tranexamic-acid" },
    { kind: "mark", atMs: s(150), task: "analgesia" },
    { kind: "mark", atMs: s(160), task: "splinting" },
    { kind: "mark", atMs: s(170), task: "permissive-hypotension" },
    { kind: "mark", atMs: s(180), task: "warmed-fluids" },
    { kind: "mark", atMs: s(200), task: "prevent-hypothermia" },
    { kind: "tick", atMs: s(206) },
    { kind: "mark", atMs: s(220), task: "reassess" },
    { kind: "mark", atMs: s(230), task: "scene-time" },
    { kind: "mark", atMs: s(240), task: "trauma-centre-alert" },
    { kind: "tick", atMs: s(246) },
  ],
  phasePath: ["primary-survey", "bleeding-controlled", "packaged", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `trauma-haemorrhage` gives oxygen but never controls the bleeding: the instructor
 * lowers the pressure, the systolic stays below 70 mmHg for three minutes, the patient arrests
 * in PEA and, with the causes untreated for ten minutes, ends in asystole.
 */
const TRAUMA_HAEMORRHAGE_STRUGGLING: FixtureRun = {
  scenarioId: "trauma-haemorrhage",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "airway-oxygen" },
    { kind: "tick", atMs: s(40), vitals: { systolic: 60 } },
    { kind: "tick", atMs: s(130), vitals: { systolic: 60 } },
    { kind: "tick", atMs: s(225), vitals: { systolic: 60 } },
    { kind: "tick", atMs: s(231), vitals: { systolic: 60 } },
    { kind: "tick", atMs: s(831) },
    { kind: "tick", atMs: s(837) },
  ],
  phasePath: ["primary-survey", "traumatic-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `trauma-haemorrhage`. */
export const TRAUMA_HAEMORRHAGE_FIXTURE_RUNS: readonly FixtureRun[] = [
  TRAUMA_HAEMORRHAGE_GOOD,
  TRAUMA_HAEMORRHAGE_STRUGGLING,
];

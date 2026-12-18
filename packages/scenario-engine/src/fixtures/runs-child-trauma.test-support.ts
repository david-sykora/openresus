import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `child-trauma` stops the catastrophic bleeding, works through the XABCDE, secures access,
 * gives tranexamic acid and the first warmed bolus; then the pelvic binder, the splint, analgesia,
 * disability and exposure, the packaging, the pre-alert with ATMIST and the handover at the paediatric
 * trauma centre.
 */
const CHILD_TRAUMA_GOOD: FixtureRun = {
  scenarioId: "child-trauma",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(30), task: "catastrophic-bleeding" },
    { kind: "mark", atMs: s(45), task: "cervical-spine" },
    { kind: "mark", atMs: s(60), task: "airway-oxygen" },
    { kind: "mark", atMs: s(90), task: "chest-check" },
    { kind: "mark", atMs: s(100), task: "shock-recognition" },
    { kind: "mark", atMs: s(180), task: "access" },
    { kind: "mark", atMs: s(240), task: "tranexamic-acid" },
    { kind: "mark", atMs: s(300), task: "fluid-bolus" },
    { kind: "tick", atMs: s(306) },
    { kind: "mark", atMs: s(330), task: "pelvic-binder" },
    { kind: "mark", atMs: s(380), task: "femur-splint" },
    { kind: "mark", atMs: s(400), task: "analgesia" },
    { kind: "mark", atMs: s(420), task: "disability" },
    { kind: "mark", atMs: s(450), task: "exposure-warmth" },
    { kind: "tick", atMs: s(456) },
    { kind: "mark", atMs: s(480), task: "spinal-motion-restriction" },
    { kind: "mark", atMs: s(500), task: "scene-time" },
    { kind: "mark", atMs: s(520), task: "trauma-centre-alert" },
    { kind: "mark", atMs: s(600), task: "reassess-en-route" },
    { kind: "tick", atMs: s(606) },
  ],
  phasePath: ["primary-survey", "bleeding-controlled", "packaged", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `child-trauma` cares for the spine and the airway but does not stop the bleeding; the
 * instructor lowers the pressure, the child arrests after 3 minutes and, with the causes untreated for
 * 10 minutes, ends in asystole.
 */
const CHILD_TRAUMA_STRUGGLING: FixtureRun = {
  scenarioId: "child-trauma",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "cervical-spine" },
    { kind: "mark", atMs: s(50), task: "airway-oxygen" },
    { kind: "tick", atMs: s(60), vitals: { systolic: 65 } },
    { kind: "tick", atMs: s(150), vitals: { systolic: 65 } },
    { kind: "tick", atMs: s(240), vitals: { systolic: 65 } },
    { kind: "tick", atMs: s(246), vitals: { systolic: 65 } },
    { kind: "mark", atMs: s(300), task: "arrest-airway" },
    { kind: "tick", atMs: s(846) },
    { kind: "tick", atMs: s(852) },
  ],
  phasePath: ["primary-survey", "traumatic-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `child-trauma`. */
export const CHILD_TRAUMA_FIXTURE_RUNS: readonly FixtureRun[] = [
  CHILD_TRAUMA_GOOD,
  CHILD_TRAUMA_STRUGGLING,
];

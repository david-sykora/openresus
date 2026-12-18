import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `pulmonary-embolism` recognises PEA, gives adrenaline at once, names the embolism from
 * the history and the low EtCO2, gives the fibrinolytic and continues CPR; the circulation returns
 * and the patient is handed over after the post-ROSC care.
 */
const PULMONARY_EMBOLISM_GOOD: FixtureRun = {
  scenarioId: "pulmonary-embolism",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(15), task: "start-cpr" },
    { kind: "mark", atMs: s(30), task: "no-shock-pea" },
    { kind: "mark", atMs: s(60), task: "airway-capnography" },
    { kind: "mark", atMs: s(90), task: "adrenaline" },
    { kind: "tick", atMs: s(96) },
    { kind: "mark", atMs: s(150), task: "reversible-causes" },
    { kind: "mark", atMs: s(170), task: "pocus" },
    { kind: "mark", atMs: s(280), task: "repeat-adrenaline" },
    { kind: "mark", atMs: s(300), task: "suspect-pe" },
    { kind: "tick", atMs: s(306) },
    { kind: "mark", atMs: s(330), task: "fibrinolysis" },
    { kind: "mark", atMs: s(340), task: "prolonged-cpr" },
    { kind: "mark", atMs: s(350), task: "ecpr-thrombectomy" },
    { kind: "mark", atMs: s(360), task: "transport-decision" },
    { kind: "tick", atMs: s(366) },
    { kind: "mark", atMs: s(380), task: "confirm-rosc" },
    { kind: "mark", atMs: s(390), task: "oxygen-titration" },
    { kind: "mark", atMs: s(400), task: "careful-fluids" },
    { kind: "mark", atMs: s(410), task: "anticoagulation-decision" },
    { kind: "mark", atMs: s(420), task: "ct-centre-alert" },
    { kind: "twelveLead", atMs: s(430) },
    { kind: "tick", atMs: s(436) },
  ],
  phasePath: ["pea-first-cycles", "pea-cause-search", "fibrinolysis-given", "rosc", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `pulmonary-embolism` compresses but gives no adrenaline and names no cause: after ten
 * minutes the PEA becomes asystole.
 */
const PULMONARY_EMBOLISM_STRUGGLING: FixtureRun = {
  scenarioId: "pulmonary-embolism",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(20), task: "start-cpr" },
    { kind: "tick", atMs: s(600) },
    { kind: "tick", atMs: s(606) },
  ],
  phasePath: ["pea-first-cycles", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `pulmonary-embolism`. */
export const PULMONARY_EMBOLISM_FIXTURE_RUNS: readonly FixtureRun[] = [
  PULMONARY_EMBOLISM_GOOD,
  PULMONARY_EMBOLISM_STRUGGLING,
];

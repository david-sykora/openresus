import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `arrest-pregnancy` takes over CPR with the uterus displaced to the left, calls the
 * obstetric and neonatal help and starts preparing the hysterotomy at once; it gives adrenaline
 * through an access above the diaphragm, intubates, decides on the transport to a unit that can
 * perform the hysterotomy and pre-alerts it, the circulation returns, the displacement is kept and
 * the mother is handed over to the obstetric team.
 */
const ARREST_PREGNANCY_GOOD: FixtureRun = {
  scenarioId: "arrest-pregnancy",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(20), task: "start-cpr" },
    { kind: "mark", atMs: s(30), task: "uterine-displacement" },
    { kind: "mark", atMs: s(40), task: "prepare-hysterotomy" },
    { kind: "mark", atMs: s(50), task: "oxygen-ventilation" },
    { kind: "mark", atMs: s(60), task: "call-obstetric-neonatal" },
    { kind: "tick", atMs: s(66) },
    { kind: "mark", atMs: s(90), task: "access-above-diaphragm" },
    { kind: "mark", atMs: s(100), task: "adrenaline" },
    { kind: "mark", atMs: s(120), task: "continue-displacement" },
    { kind: "mark", atMs: s(150), task: "early-intubation" },
    { kind: "mark", atMs: s(180), task: "reversible-causes" },
    { kind: "mark", atMs: s(200), task: "magnesium-calcium" },
    { kind: "mark", atMs: s(210), task: "hysterotomy-decision" },
    { kind: "tick", atMs: s(216) },
    { kind: "mark", atMs: s(230), task: "transport-cpr" },
    { kind: "mark", atMs: s(240), task: "pre-alert-maternal" },
    { kind: "tick", atMs: s(246) },
    { kind: "mark", atMs: s(260), task: "confirm-rosc" },
    { kind: "mark", atMs: s(270), task: "keep-displacement" },
    { kind: "mark", atMs: s(280), task: "oxygen-titration" },
    { kind: "mark", atMs: s(290), task: "pressure-support" },
    { kind: "twelveLead", atMs: s(300) },
    { kind: "tick", atMs: s(306) },
  ],
  phasePath: ["collapse-pea", "als-causes", "hysterotomy", "rosc", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/** The team of `arrest-pregnancy` compresses without displacing the uterus or calling for help: after five minutes the heart is in asystole. */
const ARREST_PREGNANCY_STRUGGLING: FixtureRun = {
  scenarioId: "arrest-pregnancy",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "start-cpr" },
    { kind: "tick", atMs: s(300) },
    { kind: "tick", atMs: s(306) },
  ],
  phasePath: ["collapse-pea", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `arrest-pregnancy`. */
export const ARREST_PREGNANCY_FIXTURE_RUNS: readonly FixtureRun[] = [
  ARREST_PREGNANCY_GOOD,
  ARREST_PREGNANCY_STRUGGLING,
];

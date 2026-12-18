import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `hypothermic-arrest` gives three shocks and a single dose of adrenaline below 30 °C, withholds
 * amiodarone and prepares the transport to the ECLS centre; the instructor announces 30 °C, a shock restores the circulation and
 * the patient is handed over warming.
 */
const HYPOTHERMIC_ARREST_GOOD: FixtureRun = {
  scenarioId: "hypothermic-arrest",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(20), task: "signs-of-life" },
    { kind: "mark", atMs: s(30), task: "start-cpr" },
    { kind: "mark", atMs: s(50), task: "core-temperature" },
    { kind: "shock", atMs: s(60), energyJ: 150 },
    { kind: "tick", atMs: s(66) },
    { kind: "mark", atMs: s(180), task: "second-shock" },
    { kind: "mark", atMs: s(200), task: "airway" },
    { kind: "mark", atMs: s(220), task: "vascular-access" },
    { kind: "mark", atMs: s(240), task: "insulate" },
    { kind: "mark", atMs: s(300), task: "third-shock" },
    { kind: "mark", atMs: s(305), task: "adrenaline-once" },
    { kind: "mark", atMs: s(310), task: "withhold-amiodarone" },
    { kind: "mark", atMs: s(320), task: "pause-shocks" },
    { kind: "tick", atMs: s(326) },
    { kind: "mark", atMs: s(340), task: "ecls-alert" },
    { kind: "mark", atMs: s(350), task: "continuous-cpr" },
    { kind: "mark", atMs: s(360), task: "horizontal-move" },
    { kind: "command", atMs: s(400), command: { type: "fireTransition", transitionIndex: 1 } },
    { kind: "mark", atMs: s(410), task: "adrenaline-doubled" },
    { kind: "mark", atMs: s(415), task: "amiodarone" },
    { kind: "shock", atMs: s(420), energyJ: 200 },
    { kind: "tick", atMs: s(426) },
    { kind: "mark", atMs: s(430), task: "confirm-rosc" },
    { kind: "mark", atMs: s(440), task: "continue-rewarming" },
    { kind: "mark", atMs: s(450), task: "ventilation-targets" },
    { kind: "mark", atMs: s(460), task: "tolerate-bradycardia" },
    { kind: "twelveLead", atMs: s(470) },
    { kind: "tick", atMs: s(476) },
  ],
  phasePath: [
    "found-in-vf",
    "vf-below-thirty",
    "transport-decision",
    "vf-above-thirty",
    "rosc",
    "handover",
  ],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/** The team of `hypothermic-arrest` compresses but never shocks: after five minutes the fibrillation becomes asystole. */
const HYPOTHERMIC_ARREST_STRUGGLING: FixtureRun = {
  scenarioId: "hypothermic-arrest",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(40), task: "start-cpr" },
    { kind: "tick", atMs: s(300) },
    { kind: "tick", atMs: s(306) },
  ],
  phasePath: ["found-in-vf", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `hypothermic-arrest`. */
export const HYPOTHERMIC_ARREST_FIXTURE_RUNS: readonly FixtureRun[] = [
  HYPOTHERMIC_ARREST_GOOD,
  HYPOTHERMIC_ARREST_STRUGGLING,
];

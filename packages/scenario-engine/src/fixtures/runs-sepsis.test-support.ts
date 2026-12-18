import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `sepsis` recognises the sepsis with the screening tool, gives oxygen, access and the
 * first bolus, reassesses the fluids, arranges the antibiotics, reaches the mean pressure target,
 * acquires the 12-lead ECG during the transport and hands the patient over.
 */
const SEPSIS_GOOD: FixtureRun = {
  scenarioId: "sepsis",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(30), task: "recognise-sepsis" },
    { kind: "mark", atMs: s(45), task: "oxygen" },
    { kind: "mark", atMs: s(90), task: "iv-access" },
    { kind: "mark", atMs: s(100), task: "temperature" },
    { kind: "mark", atMs: s(110), task: "source-urinary" },
    { kind: "mark", atMs: s(150), task: "fluid-bolus" },
    { kind: "tick", atMs: s(156) },
    { kind: "mark", atMs: s(300), task: "reassess-fluids" },
    { kind: "mark", atMs: s(360), task: "antibiotics-alert" },
    { kind: "mark", atMs: s(380), task: "destination" },
    { kind: "mark", atMs: s(420), task: "map-target" },
    { kind: "tick", atMs: s(426) },
    { kind: "mark", atMs: s(450), task: "monitor-en-route" },
    { kind: "mark", atMs: s(470), task: "reassess-abcde" },
    { kind: "mark", atMs: s(500), task: "pre-alert" },
    { kind: "twelveLead", atMs: s(520) },
    { kind: "tick", atMs: s(526) },
  ],
  phasePath: ["septic-shock", "after-fluids", "stabilised", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `sepsis` gives oxygen but no fluids: the mean pressure stays below 60 mmHg for five
 * minutes, the patient arrests in PEA and, untreated, the PEA becomes asystole.
 */
const SEPSIS_STRUGGLING: FixtureRun = {
  scenarioId: "sepsis",
  name: "struggling team",
  steps: [
    { kind: "tick", atMs: s(10), vitals: { mean: 59 } },
    { kind: "mark", atMs: s(40), task: "oxygen" },
    { kind: "tick", atMs: s(200), vitals: { mean: 59 } },
    { kind: "tick", atMs: s(310), vitals: { mean: 59 } },
    { kind: "tick", atMs: s(316), vitals: { mean: 59 } },
    { kind: "mark", atMs: s(330), task: "start-cpr" },
    { kind: "tick", atMs: s(616) },
    { kind: "tick", atMs: s(622) },
  ],
  phasePath: ["septic-shock", "pea-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `sepsis`. */
export const SEPSIS_FIXTURE_RUNS: readonly FixtureRun[] = [SEPSIS_GOOD, SEPSIS_STRUGGLING];

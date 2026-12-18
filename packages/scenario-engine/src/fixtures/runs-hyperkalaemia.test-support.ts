import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `hyperkalaemia` recognises the hyperkalaemia from the history and the 12-lead, gives
 * calcium within two minutes, then insulin-glucose and salbutamol, pre-alerts a hospital with
 * dialysis and hands the patient over in a stable rhythm.
 */
const HYPERKALAEMIA_GOOD: FixtureRun = {
  scenarioId: "hyperkalaemia",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(20), task: "recognise-hyperkalaemia" },
    { kind: "mark", atMs: s(40), task: "oxygen-access" },
    { kind: "twelveLead", atMs: s(60) },
    { kind: "mark", atMs: s(80), task: "calcium-before-bradycardia-drugs" },
    { kind: "mark", atMs: s(120), task: "calcium" },
    { kind: "tick", atMs: s(126) },
    { kind: "mark", atMs: s(150), task: "glucose-check" },
    { kind: "mark", atMs: s(160), task: "bicarbonate-restraint" },
    { kind: "mark", atMs: s(170), task: "bradycardia-after-calcium" },
    { kind: "mark", atMs: s(180), task: "insulin-glucose" },
    { kind: "mark", atMs: s(200), task: "salbutamol" },
    { kind: "tick", atMs: s(206) },
    { kind: "mark", atMs: s(240), task: "dialysis-alert" },
    { kind: "mark", atMs: s(250), task: "continuous-monitoring" },
    { kind: "mark", atMs: s(260), task: "repeat-glucose" },
    { kind: "tick", atMs: s(266) },
  ],
  phasePath: ["bradycardia-ecg-changes", "calcium-given", "stabilised", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `hyperkalaemia` suspects the diagnosis but never gives calcium: after six minutes the
 * slow wide complexes lose their output (PEA), the team compresses, and ten minutes later the
 * rhythm is asystole.
 */
const HYPERKALAEMIA_STRUGGLING: FixtureRun = {
  scenarioId: "hyperkalaemia",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "recognise-hyperkalaemia" },
    { kind: "mark", atMs: s(60), task: "oxygen-access" },
    { kind: "tick", atMs: s(360) },
    { kind: "tick", atMs: s(366) },
    { kind: "mark", atMs: s(380), task: "start-cpr-pea" },
    { kind: "tick", atMs: s(966) },
    { kind: "tick", atMs: s(972) },
  ],
  phasePath: ["bradycardia-ecg-changes", "pea-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `hyperkalaemia`. */
export const HYPERKALAEMIA_FIXTURE_RUNS: readonly FixtureRun[] = [
  HYPERKALAEMIA_GOOD,
  HYPERKALAEMIA_STRUGGLING,
];

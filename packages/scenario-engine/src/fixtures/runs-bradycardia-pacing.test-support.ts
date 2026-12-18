import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `bradycardia-pacing` assesses the patient, acquires the 12-lead ECG, gives no
 * atropine and decides on pacing; it prepares pacing with analgesia and a second-line drug, the
 * instructor confirms the capture (a fixture cannot pace), the team verifies the mechanical
 * capture, stabilises the patient and hands him over to a centre with pacing.
 */
const BRADYCARDIA_PACING_GOOD: FixtureRun = {
  scenarioId: "bradycardia-pacing",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(30), task: "adverse-features" },
    { kind: "mark", atMs: s(45), task: "oxygen-if-hypoxic" },
    { kind: "mark", atMs: s(90), task: "iv-access" },
    { kind: "twelveLead", atMs: s(150) },
    { kind: "mark", atMs: s(170), task: "no-atropine" },
    { kind: "mark", atMs: s(180), task: "pacing-decision" },
    { kind: "tick", atMs: s(186) },
    { kind: "mark", atMs: s(200), task: "risk-of-asystole" },
    { kind: "mark", atMs: s(230), task: "second-line-drug" },
    { kind: "mark", atMs: s(260), task: "analgesia-sedation" },
    { kind: "mark", atMs: s(290), task: "prepare-pacing" },
    { kind: "command", atMs: s(320), command: { type: "fireTransition", transitionIndex: 2 } },
    { kind: "mark", atMs: s(340), task: "mechanical-capture" },
    { kind: "mark", atMs: s(360), task: "output-margin" },
    { kind: "mark", atMs: s(380), task: "reassess-after-capture" },
    { kind: "tick", atMs: s(386) },
    { kind: "mark", atMs: s(420), task: "cause-search" },
    { kind: "mark", atMs: s(450), task: "pacing-centre-alert" },
    { kind: "mark", atMs: s(480), task: "transport-on-pacer" },
    { kind: "tick", atMs: s(486) },
  ],
  phasePath: [
    "unstable-bradycardia",
    "pacing-preparation",
    "pacing-capture",
    "stabilised",
    "handover",
  ],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `bradycardia-pacing` secures access and decides on pacing but never paces: after
 * eight minutes without effective treatment the block becomes asystole.
 */
const BRADYCARDIA_PACING_STRUGGLING: FixtureRun = {
  scenarioId: "bradycardia-pacing",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(60), task: "iv-access" },
    { kind: "mark", atMs: s(120), task: "pacing-decision" },
    { kind: "tick", atMs: s(126) },
    { kind: "tick", atMs: s(606) },
    { kind: "tick", atMs: s(612) },
  ],
  phasePath: ["unstable-bradycardia", "pacing-preparation", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `bradycardia-pacing`. */
export const BRADYCARDIA_PACING_FIXTURE_RUNS: readonly FixtureRun[] = [
  BRADYCARDIA_PACING_GOOD,
  BRADYCARDIA_PACING_STRUGGLING,
];

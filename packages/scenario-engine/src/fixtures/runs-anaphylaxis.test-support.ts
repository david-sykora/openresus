import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `anaphylaxis` removes the sting, calls for help, gives the intramuscular adrenaline
 * within the deadline, lies the patient down with the legs raised and gives oxygen; after the
 * first dose it secures access, gives fluids and salbutamol, repeats the adrenaline after five
 * minutes, and hands the improving patient over lying down.
 */
const ANAPHYLAXIS_GOOD: FixtureRun = {
  scenarioId: "anaphylaxis",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(20), task: "remove-trigger" },
    { kind: "mark", atMs: s(30), task: "call-for-help" },
    { kind: "mark", atMs: s(40), task: "position" },
    { kind: "mark", atMs: s(60), task: "adrenaline-im" },
    { kind: "tick", atMs: s(66) },
    { kind: "mark", atMs: s(80), task: "oxygen" },
    { kind: "mark", atMs: s(120), task: "reassess" },
    { kind: "mark", atMs: s(200), task: "fluids" },
    { kind: "mark", atMs: s(240), task: "salbutamol" },
    { kind: "mark", atMs: s(360), task: "adrenaline-repeat" },
    { kind: "tick", atMs: s(366) },
    { kind: "mark", atMs: s(380), task: "keep-lying" },
    { kind: "mark", atMs: s(390), task: "antihistamine" },
    { kind: "mark", atMs: s(400), task: "observation-plan" },
    { kind: "mark", atMs: s(410), task: "document" },
    { kind: "tick", atMs: s(416) },
  ],
  phasePath: ["anaphylaxis", "persistent", "improving", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `anaphylaxis` calls for help but never gives the adrenaline: after six minutes the
 * patient arrests in PEA, and eight minutes later the rhythm is asystole.
 */
const ANAPHYLAXIS_STRUGGLING: FixtureRun = {
  scenarioId: "anaphylaxis",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "call-for-help" },
    { kind: "tick", atMs: s(360) },
    { kind: "tick", atMs: s(366) },
    { kind: "mark", atMs: s(380), task: "start-cpr" },
    { kind: "tick", atMs: s(850) },
    { kind: "tick", atMs: s(856) },
  ],
  phasePath: ["anaphylaxis", "pea-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `anaphylaxis`. */
export const ANAPHYLAXIS_FIXTURE_RUNS: readonly FixtureRun[] = [
  ANAPHYLAXIS_GOOD,
  ANAPHYLAXIS_STRUGGLING,
];

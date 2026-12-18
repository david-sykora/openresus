import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `post-rosc-child` acquires the 12-lead, titrates the oxygen, ventilates to normocapnia
 * and raises the pressure before the four minutes run out, then sedates the child, looks for the
 * cause, pre-alerts the paediatric intensive care unit and hands the child over.
 */
const POST_ROSC_CHILD_GOOD: FixtureRun = {
  scenarioId: "post-rosc-child",
  name: "good team",
  steps: [
    { kind: "tick", atMs: s(10), vitals: { systolic: 74 } },
    { kind: "twelveLead", atMs: s(40) },
    { kind: "mark", atMs: s(60), task: "oxygen-target" },
    { kind: "mark", atMs: s(70), task: "temperature" },
    { kind: "mark", atMs: s(80), task: "normocapnia" },
    { kind: "mark", atMs: s(90), task: "pressure-target" },
    { kind: "tick", atMs: s(96) },
    { kind: "mark", atMs: s(110), task: "analgesia-sedation" },
    { kind: "mark", atMs: s(120), task: "cause-search" },
    { kind: "mark", atMs: s(130), task: "picu-alert" },
    { kind: "mark", atMs: s(140), task: "reassess-abcde" },
    { kind: "tick", atMs: s(146) },
  ],
  phasePath: ["goals", "stabilised", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/** The systolic pressure stays at 74 mmHg for four minutes: re-arrest in PEA, then asystole. */
const POST_ROSC_CHILD_STRUGGLING: FixtureRun = {
  scenarioId: "post-rosc-child",
  name: "struggling team",
  steps: [
    { kind: "tick", atMs: s(10), vitals: { systolic: 74 } },
    { kind: "tick", atMs: s(130), vitals: { systolic: 74 } },
    { kind: "tick", atMs: s(250), vitals: { systolic: 74 } },
    { kind: "tick", atMs: s(256), vitals: { systolic: 74 } },
    { kind: "mark", atMs: s(270), task: "restart-cpr" },
    { kind: "tick", atMs: s(556) },
    { kind: "tick", atMs: s(562) },
  ],
  phasePath: ["goals", "re-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `post-rosc-child`. */
export const POST_ROSC_CHILD_FIXTURE_RUNS: readonly FixtureRun[] = [
  POST_ROSC_CHILD_GOOD,
  POST_ROSC_CHILD_STRUGGLING,
];

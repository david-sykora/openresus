import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `stroke` recognises the stroke with FAST, fixes the onset time and the glucose,
 * acquires the 12-lead ECG, screens for a large-vessel occlusion, leaves the scene with the
 * pre-alert and hands the patient over to the stroke unit.
 */
const STROKE_GOOD: FixtureRun = {
  scenarioId: "stroke",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(40), task: "abcde-oxygen" },
    { kind: "mark", atMs: s(50), task: "consciousness-swallowing" },
    { kind: "mark", atMs: s(60), task: "fast-recognition" },
    { kind: "mark", atMs: s(90), task: "onset-time" },
    { kind: "mark", atMs: s(120), task: "glucose" },
    { kind: "tick", atMs: s(126) },
    { kind: "twelveLead", atMs: s(150) },
    { kind: "mark", atMs: s(180), task: "lvo-screen" },
    { kind: "mark", atMs: s(200), task: "blood-pressure" },
    { kind: "mark", atMs: s(210), task: "nil-by-mouth" },
    { kind: "mark", atMs: s(220), task: "protect-position" },
    { kind: "tick", atMs: s(226) },
    { kind: "mark", atMs: s(260), task: "stroke-alert" },
    { kind: "mark", atMs: s(280), task: "medication-anticoagulant" },
    { kind: "mark", atMs: s(300), task: "scene-time" },
    { kind: "mark", atMs: s(320), task: "monitoring-transport" },
    { kind: "tick", atMs: s(326) },
  ],
  phasePath: ["recognition", "assessment-destination", "transport-prealert", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `stroke` recognises the stroke but never fixes the onset time or the glucose: after
 * eight minutes the patient vomits, the airway is not managed, a hypoxic PEA arrest follows and
 * becomes asystole.
 */
const STROKE_STRUGGLING: FixtureRun = {
  scenarioId: "stroke",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(60), task: "fast-recognition" },
    { kind: "tick", atMs: s(480) },
    { kind: "tick", atMs: s(486) },
    { kind: "tick", atMs: s(786) },
    { kind: "tick", atMs: s(792) },
    { kind: "tick", atMs: s(1092) },
    { kind: "tick", atMs: s(1098) },
  ],
  phasePath: ["recognition", "vomiting-airway", "pea-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `stroke`. */
export const STROKE_FIXTURE_RUNS: readonly FixtureRun[] = [STROKE_GOOD, STROKE_STRUGGLING];

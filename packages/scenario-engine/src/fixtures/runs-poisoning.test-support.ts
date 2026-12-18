import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `poisoning` secures the scene, ventilates before any drug, titrates naloxone until
 * the patient breathes, measures glucose and temperature, acquires the 12-lead ECG, watches for
 * re-sedation and transports the awake patient to the handover.
 */
const POISONING_GOOD: FixtureRun = {
  scenarioId: "poisoning",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(20), task: "scene-safety" },
    { kind: "mark", atMs: s(30), task: "recognise-opioid" },
    { kind: "mark", atMs: s(60), task: "ventilate-first" },
    { kind: "tick", atMs: s(66) },
    { kind: "mark", atMs: s(120), task: "iv-access" },
    { kind: "mark", atMs: s(130), task: "continue-ventilation" },
    { kind: "mark", atMs: s(150), task: "naloxone" },
    { kind: "mark", atMs: s(160), task: "not-to-wakefulness" },
    { kind: "tick", atMs: s(166) },
    { kind: "mark", atMs: s(200), task: "glucose" },
    { kind: "mark", atMs: s(220), task: "temperature" },
    { kind: "mark", atMs: s(240), task: "other-toxins" },
    { kind: "twelveLead", atMs: s(260) },
    { kind: "mark", atMs: s(280), task: "observe-resedation" },
    { kind: "tick", atMs: s(286) },
    { kind: "mark", atMs: s(320), task: "poison-centre" },
    { kind: "mark", atMs: s(340), task: "transport-awake" },
    { kind: "mark", atMs: s(360), task: "monitor-en-route" },
    { kind: "mark", atMs: s(380), task: "pre-alert" },
    { kind: "tick", atMs: s(386) },
  ],
  phasePath: ["unresponsive", "ventilated", "breathing-drowsy", "awake-observed", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `poisoning` looks for the antidote instead of ventilating: after three minutes
 * without ventilation the hypoxia ends in PEA and, untreated, in asystole.
 */
const POISONING_STRUGGLING: FixtureRun = {
  scenarioId: "poisoning",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(20), task: "scene-safety" },
    { kind: "tick", atMs: s(180) },
    { kind: "tick", atMs: s(186) },
    { kind: "mark", atMs: s(200), task: "cpr-ventilation" },
    { kind: "tick", atMs: s(486) },
    { kind: "tick", atMs: s(492) },
  ],
  phasePath: ["unresponsive", "hypoxic-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `poisoning`. */
export const POISONING_FIXTURE_RUNS: readonly FixtureRun[] = [POISONING_GOOD, POISONING_STRUGGLING];

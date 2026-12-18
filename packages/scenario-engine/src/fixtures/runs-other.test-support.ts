import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/** The team synchronises both shocks of `tachycardia-pulse` and reaches the handover. */
const TACHYCARDIA_GOOD: FixtureRun = {
  scenarioId: "tachycardia-pulse",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(10), task: "assess-instability" },
    { kind: "sync", atMs: s(30), on: true },
    { kind: "shock", atMs: s(60), energyJ: 100, synchronized: true },
    { kind: "tick", atMs: s(66) },
    { kind: "shock", atMs: s(120), energyJ: 150, synchronized: true },
    { kind: "tick", atMs: s(126) },
    { kind: "twelveLead", atMs: s(140) },
    { kind: "mark", atMs: s(145), task: "reassess-stable" },
    { kind: "mark", atMs: s(150), task: "cause-search" },
    { kind: "tick", atMs: s(156) },
  ],
  phasePath: ["unstable-tachycardia", "persistent-tachycardia", "sinus-rhythm", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/** The team forgets Sync: the shock is not synchronised, and the patient falls into VF and asystole. */
const TACHYCARDIA_STRUGGLING: FixtureRun = {
  scenarioId: "tachycardia-pulse",
  name: "struggling team",
  steps: [
    { kind: "shock", atMs: s(40), energyJ: 200, synchronized: false },
    { kind: "tick", atMs: s(46) },
    { kind: "tick", atMs: s(346) },
    { kind: "tick", atMs: s(352) },
  ],
  phasePath: ["unstable-tachycardia", "vf-deterioration", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The team treats the four causes of `traumatic-arrest` and confirms both proposals (ask mode). */
const TRAUMA_GOOD: FixtureRun = {
  scenarioId: "traumatic-arrest",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(30), task: "stop-bleeding" },
    { kind: "mark", atMs: s(45), task: "secure-airway" },
    { kind: "mark", atMs: s(60), task: "decompress-chest" },
    { kind: "mark", atMs: s(75), task: "give-volume" },
    { kind: "command", atMs: s(80), command: { type: "confirmTransition" } },
    { kind: "mark", atMs: s(100), task: "control-bleeding" },
    { kind: "mark", atMs: s(110), task: "permissive-hypotension" },
    { kind: "mark", atMs: s(120), task: "tranexamic-acid" },
    { kind: "mark", atMs: s(130), task: "scene-time" },
    { kind: "command", atMs: s(135), command: { type: "confirmTransition" } },
  ],
  phasePath: ["traumatic-arrest", "rosc-hypotension", "transport"],
  end: { phaseId: "transport", status: "ended", endCause: "finished" },
};

/** The team of `traumatic-arrest` does not treat the causes; after 10 minutes the proposal is confirmed. */
const TRAUMA_STRUGGLING: FixtureRun = {
  scenarioId: "traumatic-arrest",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(60), task: "secure-airway" },
    { kind: "tick", atMs: s(600) },
    { kind: "command", atMs: s(610), command: { type: "confirmTransition" } },
  ],
  phasePath: ["traumatic-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The team reaches the oxygen and pressure goals of `post-rosc-adult` and hands the patient over. */
const POST_ROSC_GOOD: FixtureRun = {
  scenarioId: "post-rosc-adult",
  name: "good team",
  steps: [
    { kind: "tick", atMs: s(10), vitals: { mean: 61 } },
    { kind: "twelveLead", atMs: s(40) },
    { kind: "mark", atMs: s(60), task: "oxygen-target" },
    { kind: "mark", atMs: s(90), task: "map-target" },
    { kind: "tick", atMs: s(96) },
    { kind: "mark", atMs: s(110), task: "cause-search" },
    { kind: "mark", atMs: s(120), task: "temperature" },
    { kind: "mark", atMs: s(130), task: "destination" },
    { kind: "tick", atMs: s(136) },
  ],
  phasePath: ["goals", "stabilised", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/** The mean pressure stays below 65 mmHg for four minutes: VF, then asystole. */
const POST_ROSC_STRUGGLING: FixtureRun = {
  scenarioId: "post-rosc-adult",
  name: "struggling team",
  steps: [
    { kind: "tick", atMs: s(10), vitals: { mean: 61 } },
    { kind: "tick", atMs: s(130), vitals: { mean: 61 } },
    { kind: "tick", atMs: s(250), vitals: { mean: 61 } },
    { kind: "tick", atMs: s(256), vitals: { mean: 61 } },
    { kind: "tick", atMs: s(556) },
    { kind: "tick", atMs: s(562) },
  ],
  phasePath: ["goals", "vf-relapse", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of the other three scenarios. */
export const OTHER_FIXTURE_RUNS: readonly FixtureRun[] = [
  TACHYCARDIA_GOOD,
  TACHYCARDIA_STRUGGLING,
  TRAUMA_GOOD,
  TRAUMA_STRUGGLING,
  POST_ROSC_GOOD,
  POST_ROSC_STRUGGLING,
];

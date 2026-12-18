import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `acs-stemi` examines the patient, applies the pads, gives aspirin and acquires the
 * 12-lead ECG within 10 minutes; it reads the inferior STEMI, alerts the catheter laboratory,
 * treats the pain, gives the antithrombotic drugs of the local protocol and hands the patient over
 * for primary PCI.
 */
const ACS_STEMI_GOOD: FixtureRun = {
  scenarioId: "acs-stemi",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(30), task: "abcde-monitoring" },
    { kind: "mark", atMs: s(60), task: "pads-precaution" },
    { kind: "mark", atMs: s(120), task: "aspirin" },
    { kind: "mark", atMs: s(150), task: "iv-access" },
    { kind: "twelveLead", atMs: s(240) },
    { kind: "tick", atMs: s(246) },
    { kind: "mark", atMs: s(270), task: "read-ecg" },
    { kind: "mark", atMs: s(300), task: "nitrate" },
    { kind: "mark", atMs: s(330), task: "analgesia" },
    { kind: "mark", atMs: s(350), task: "oxygen-only-if-low" },
    { kind: "mark", atMs: s(400), task: "pci-alert" },
    { kind: "tick", atMs: s(406) },
    { kind: "mark", atMs: s(430), task: "antithrombotics" },
    { kind: "mark", atMs: s(450), task: "reperfusion-window" },
    { kind: "mark", atMs: s(470), task: "transport-monitoring" },
    { kind: "tick", atMs: s(476) },
  ],
  phasePath: ["chest-pain", "stemi-diagnosed", "treatment-transport", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `acs-stemi` acquires the 12-lead ECG late and without the pads on; the instructor
 * fires the ventricular fibrillation trap and the team gives no shock: after five minutes the
 * fibrillation becomes asystole.
 */
const ACS_STEMI_STRUGGLING: FixtureRun = {
  scenarioId: "acs-stemi",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(60), task: "abcde-monitoring" },
    { kind: "twelveLead", atMs: s(700) },
    { kind: "tick", atMs: s(706) },
    { kind: "command", atMs: s(720), command: { type: "fireTransition", transitionIndex: 1 } },
    { kind: "tick", atMs: s(1020) },
    { kind: "tick", atMs: s(1026) },
  ],
  phasePath: ["chest-pain", "stemi-diagnosed", "vf-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `acs-stemi`. */
export const ACS_STEMI_FIXTURE_RUNS: readonly FixtureRun[] = [ACS_STEMI_GOOD, ACS_STEMI_STRUGGLING];

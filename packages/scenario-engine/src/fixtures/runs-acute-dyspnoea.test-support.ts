import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `acute-dyspnoea` sits the patient up, gives oxygen, acquires the 12-lead ECG,
 * starts CPAP and the nitrate; on CPAP it gives the diuretic, avoids opioids, looks for the
 * trigger and watches for exhaustion; the improving patient is pre-alerted and handed over on CPAP.
 */
const ACUTE_DYSPNOEA_GOOD: FixtureRun = {
  scenarioId: "acute-dyspnoea",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(20), task: "assess" },
    { kind: "mark", atMs: s(40), task: "sit-up-oxygen" },
    { kind: "mark", atMs: s(60), task: "iv-access" },
    { kind: "twelveLead", atMs: s(90) },
    { kind: "mark", atMs: s(150), task: "cpap" },
    { kind: "mark", atMs: s(180), task: "nitrate" },
    { kind: "tick", atMs: s(186) },
    { kind: "mark", atMs: s(200), task: "avoid-opioids" },
    { kind: "mark", atMs: s(240), task: "diuretic" },
    { kind: "mark", atMs: s(260), task: "titrate-nitrate" },
    { kind: "mark", atMs: s(300), task: "trigger-search" },
    { kind: "mark", atMs: s(330), task: "watch-exhaustion" },
    { kind: "tick", atMs: s(336) },
    { kind: "mark", atMs: s(350), task: "pre-alert" },
    { kind: "mark", atMs: s(360), task: "continue-cpap" },
    { kind: "mark", atMs: s(370), task: "reassess-improving" },
    { kind: "tick", atMs: s(376) },
  ],
  phasePath: ["respiratory-distress", "on-cpap", "improving", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `acute-dyspnoea` recognises the oedema but gives neither oxygen nor CPAP: the
 * instructor keeps the SpO2 below 80 % and after four minutes the patient is exhausted with a
 * hypoxic bradycardia; three minutes later he arrests in PEA and eight minutes later in asystole.
 */
const ACUTE_DYSPNOEA_STRUGGLING: FixtureRun = {
  scenarioId: "acute-dyspnoea",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "assess" },
    { kind: "tick", atMs: s(60), vitals: { spo2: 74 } },
    { kind: "tick", atMs: s(180), vitals: { spo2: 74 } },
    { kind: "tick", atMs: s(300), vitals: { spo2: 74 } },
    { kind: "tick", atMs: s(306), vitals: { spo2: 74 } },
    { kind: "tick", atMs: s(490) },
    { kind: "tick", atMs: s(496) },
    { kind: "tick", atMs: s(980) },
    { kind: "tick", atMs: s(986) },
  ],
  phasePath: ["respiratory-distress", "exhaustion", "pea-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `acute-dyspnoea`. */
export const ACUTE_DYSPNOEA_FIXTURE_RUNS: readonly FixtureRun[] = [
  ACUTE_DYSPNOEA_GOOD,
  ACUTE_DYSPNOEA_STRUGGLING,
];

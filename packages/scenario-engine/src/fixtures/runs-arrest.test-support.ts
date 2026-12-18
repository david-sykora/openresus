import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

const ROSC_TASKS = ["confirm-rosc", "abcde", "raise-pressure"] as const;

/** The team of `als-adult` shocks on time, gives the drugs after the third shock and brings the patient to the handover. */
const ALS_ADULT_GOOD: FixtureRun = {
  scenarioId: "als-adult",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(5), task: "start-cpr" },
    { kind: "shock", atMs: s(30), energyJ: 150 },
    { kind: "tick", atMs: s(36) },
    { kind: "shock", atMs: s(150), energyJ: 200 },
    { kind: "tick", atMs: s(156) },
    { kind: "shock", atMs: s(270), energyJ: 200 },
    { kind: "tick", atMs: s(276) },
    { kind: "mark", atMs: s(290), task: "adrenaline" },
    { kind: "mark", atMs: s(300), task: "amiodarone" },
    { kind: "shock", atMs: s(390), energyJ: 200 },
    { kind: "tick", atMs: s(396) },
    ...ROSC_TASKS.map((task, index) => ({
      kind: "mark" as const,
      atMs: s(400 + index),
      task,
    })),
    { kind: "tick", atMs: s(410) },
    { kind: "mark", atMs: s(420), task: "spo2-target" },
    { kind: "twelveLead", atMs: s(430) },
    { kind: "mark", atMs: s(435), task: "notify-receiving" },
    { kind: "tick", atMs: s(441) },
  ],
  phasePath: [
    "vf-first-cycle",
    "vf-second-cycle",
    "vf-after-second-shock",
    "vf-after-third-shock",
    "rosc",
    "post-rosc",
    "handover",
  ],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/** The team of `als-adult` does not shock, and the fibrillation runs into asystole. */
const ALS_ADULT_STRUGGLING: FixtureRun = {
  scenarioId: "als-adult",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(20), task: "start-cpr" },
    { kind: "shock", atMs: s(100), energyJ: 100 },
    { kind: "tick", atMs: s(300) },
    { kind: "tick", atMs: s(306) },
  ],
  phasePath: ["vf-first-cycle", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The team of `als-child` shocks with 4 J/kg (80 J at 20 kg) four times and gives the drugs after the third. */
const ALS_CHILD_GOOD: FixtureRun = {
  scenarioId: "als-child",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(5), task: "start-cpr" },
    { kind: "shock", atMs: s(40), energyJ: 100 },
    { kind: "tick", atMs: s(46) },
    { kind: "shock", atMs: s(160), energyJ: 100 },
    { kind: "tick", atMs: s(166) },
    { kind: "shock", atMs: s(280), energyJ: 100 },
    { kind: "tick", atMs: s(286) },
    { kind: "mark", atMs: s(300), task: "adrenaline" },
    { kind: "mark", atMs: s(310), task: "amiodarone" },
    { kind: "shock", atMs: s(400), energyJ: 100 },
    { kind: "tick", atMs: s(406) },
    { kind: "mark", atMs: s(410), task: "confirm-rosc" },
    { kind: "mark", atMs: s(412), task: "abcde" },
    { kind: "mark", atMs: s(415), task: "oxygen-target" },
    { kind: "tick", atMs: s(422) },
    { kind: "twelveLead", atMs: s(440) },
    { kind: "mark", atMs: s(445), task: "glucose" },
    { kind: "mark", atMs: s(450), task: "notify-receiving" },
    { kind: "tick", atMs: s(456) },
  ],
  phasePath: [
    "vf-first-cycle",
    "vf-second-cycle",
    "vf-after-second-shock",
    "vf-after-third-shock",
    "rosc",
    "post-rosc",
    "handover",
  ],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/** The team of `als-child` shocks with the adult's 50 J, which is below 4 J/kg, and the child is lost. */
const ALS_CHILD_STRUGGLING: FixtureRun = {
  scenarioId: "als-child",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(10), task: "start-cpr" },
    { kind: "shock", atMs: s(60), energyJ: 50 },
    { kind: "tick", atMs: s(300) },
    { kind: "tick", atMs: s(306) },
  ],
  phasePath: ["vf-first-cycle", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of the two arrest scenarios. */
export const ARREST_FIXTURE_RUNS: readonly FixtureRun[] = [
  ALS_ADULT_GOOD,
  ALS_ADULT_STRUGGLING,
  ALS_CHILD_GOOD,
  ALS_CHILD_STRUGGLING,
];

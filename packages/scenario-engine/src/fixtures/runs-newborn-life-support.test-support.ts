import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `newborn-life-support` dries and warms the baby, gives the inflation breaths and
 * checks the heart rate, ventilates and reassesses every 30 s, starts compressions 3:1 with
 * adrenaline when the heart rate stays below 60, stops them as the heart rate rises, weans the
 * oxygen and hands the recovered baby over with the mother.
 */
const NEWBORN_LIFE_SUPPORT_GOOD: FixtureRun = {
  scenarioId: "newborn-life-support",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(15), task: "dry-and-stimulate" },
    { kind: "mark", atMs: s(25), task: "keep-warm" },
    { kind: "mark", atMs: s(35), task: "cord-clamp" },
    { kind: "mark", atMs: s(45), task: "assess" },
    { kind: "mark", atMs: s(60), task: "inflation-breaths" },
    { kind: "tick", atMs: s(66) },
    { kind: "mark", atMs: s(100), task: "reassess-heart-rate" },
    { kind: "mark", atMs: s(110), task: "two-person-airway" },
    { kind: "mark", atMs: s(115), task: "start-oxygen" },
    { kind: "mark", atMs: s(120), task: "ventilation-breaths" },
    { kind: "tick", atMs: s(126) },
    { kind: "mark", atMs: s(140), task: "compressions-3-1" },
    { kind: "mark", atMs: s(145), task: "oxygen-100" },
    { kind: "mark", atMs: s(170), task: "airway-and-access" },
    { kind: "mark", atMs: s(200), task: "adrenaline" },
    { kind: "mark", atMs: s(230), task: "reassess-during-compressions" },
    { kind: "tick", atMs: s(236) },
    { kind: "mark", atMs: s(250), task: "stop-compressions" },
    { kind: "mark", atMs: s(270), task: "titrate-oxygen" },
    { kind: "mark", atMs: s(290), task: "pre-alert" },
    { kind: "mark", atMs: s(300), task: "glucose" },
    { kind: "tick", atMs: s(306) },
    { kind: "mark", atMs: s(400), task: "wean-oxygen" },
    { kind: "mark", atMs: s(420), task: "skin-to-skin" },
    { kind: "mark", atMs: s(430), task: "record-times" },
    { kind: "tick", atMs: s(436) },
  ],
  phasePath: [
    "born-not-breathing",
    "ventilation-hr-low",
    "compressions",
    "heart-rate-rising",
    "recovered",
    "handover",
  ],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/** The team of `newborn-life-support` dries and warms the baby but never inflates the lungs: after five minutes the heart stops. */
const NEWBORN_LIFE_SUPPORT_STRUGGLING: FixtureRun = {
  scenarioId: "newborn-life-support",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "dry-and-stimulate" },
    { kind: "mark", atMs: s(60), task: "keep-warm" },
    { kind: "tick", atMs: s(300) },
    { kind: "tick", atMs: s(306) },
  ],
  phasePath: ["born-not-breathing", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `newborn-life-support`. */
export const NEWBORN_LIFE_SUPPORT_FIXTURE_RUNS: readonly FixtureRun[] = [
  NEWBORN_LIFE_SUPPORT_GOOD,
  NEWBORN_LIFE_SUPPORT_STRUGGLING,
];

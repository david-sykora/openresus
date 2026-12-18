import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `chest-trauma` recognises the tension pneumothorax, gives oxygen and decompresses
 * the right chest within a minute, reassesses and watches for re-tension, secures access, packages
 * the patient with spine care, pre-alerts the trauma centre and hands over.
 */
const CHEST_TRAUMA_GOOD: FixtureRun = {
  scenarioId: "chest-trauma",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(20), task: "recognise-tension" },
    { kind: "mark", atMs: s(30), task: "oxygen" },
    { kind: "mark", atMs: s(60), task: "decompress-chest" },
    { kind: "tick", atMs: s(66) },
    { kind: "mark", atMs: s(80), task: "analgesia" },
    { kind: "mark", atMs: s(90), task: "chest-wound-check" },
    { kind: "mark", atMs: s(100), task: "ventilation-caution" },
    { kind: "mark", atMs: s(110), task: "reassess-decompression" },
    { kind: "mark", atMs: s(120), task: "retension-watch" },
    { kind: "mark", atMs: s(130), task: "vascular-access" },
    { kind: "tick", atMs: s(136) },
    { kind: "mark", atMs: s(150), task: "spine-care" },
    { kind: "mark", atMs: s(160), task: "reassess-en-route" },
    { kind: "mark", atMs: s(170), task: "trauma-centre-alert" },
    { kind: "tick", atMs: s(176) },
  ],
  phasePath: ["tension-pneumothorax", "decompressed", "packaged", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/**
 * The team of `chest-trauma` gives oxygen but does not decompress the chest: after four minutes
 * the patient arrests in PEA and, with the causes untreated for ten minutes, ends in asystole.
 */
const CHEST_TRAUMA_STRUGGLING: FixtureRun = {
  scenarioId: "chest-trauma",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "oxygen" },
    { kind: "tick", atMs: s(240) },
    { kind: "tick", atMs: s(246) },
    { kind: "tick", atMs: s(846) },
    { kind: "tick", atMs: s(852) },
  ],
  phasePath: ["tension-pneumothorax", "traumatic-arrest", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `chest-trauma`. */
export const CHEST_TRAUMA_FIXTURE_RUNS: readonly FixtureRun[] = [
  CHEST_TRAUMA_GOOD,
  CHEST_TRAUMA_STRUGGLING,
];

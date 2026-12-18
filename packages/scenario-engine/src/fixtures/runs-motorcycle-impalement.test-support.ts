import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `motorcycle-impalement` secures the scene and calls the fire brigade and the
 * helicopter, opens the gurgling airway under spinal motion restriction, excludes a tension
 * pneumothorax, finds the impaled stick and the femur, treats the shock with small boluses,
 * tranexamic acid and analgesia, checks the neurology, packages the patient and hands over.
 */
const MOTORCYCLE_IMPALEMENT_GOOD: FixtureRun = {
  scenarioId: "motorcycle-impalement",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(10), task: "scene-safety" },
    { kind: "mark", atMs: s(15), task: "mils-first-contact" },
    { kind: "mark", atMs: s(20), task: "general-impression" },
    { kind: "tick", atMs: s(26) },
    { kind: "mark", atMs: s(30), task: "bleeding-sweep" },
    { kind: "mark", atMs: s(40), task: "call-fire-brigade" },
    { kind: "mark", atMs: s(45), task: "hems-decision" },
    { kind: "mark", atMs: s(50), task: "helmet-removal" },
    { kind: "mark", atMs: s(60), task: "suction" },
    { kind: "mark", atMs: s(70), task: "jaw-thrust" },
    { kind: "mark", atMs: s(80), task: "spinal-motion-restriction" },
    { kind: "mark", atMs: s(90), task: "oxygen" },
    { kind: "tick", atMs: s(96) },
    { kind: "mark", atMs: s(110), task: "chest-inspection" },
    { kind: "mark", atMs: s(120), task: "chest-auscultation" },
    { kind: "mark", atMs: s(130), task: "tension-excluded" },
    { kind: "tick", atMs: s(136) },
    { kind: "mark", atMs: s(150), task: "pulse-skin" },
    { kind: "mark", atMs: s(170), task: "nibp-failed" },
    { kind: "mark", atMs: s(190), task: "back-check" },
    { kind: "mark", atMs: s(200), task: "long-bones" },
    { kind: "mark", atMs: s(220), task: "vascular-access" },
    { kind: "tick", atMs: s(226) },
    { kind: "mark", atMs: s(240), task: "object-stabilised" },
    { kind: "mark", atMs: s(260), task: "permissive-fluids" },
    { kind: "mark", atMs: s(280), task: "tranexamic-acid" },
    { kind: "mark", atMs: s(300), task: "analgesia" },
    { kind: "mark", atMs: s(420), task: "fire-brigade-cut" },
    { kind: "tick", atMs: s(426) },
    { kind: "mark", atMs: s(440), task: "gcs" },
    { kind: "mark", atMs: s(450), task: "pupils" },
    { kind: "mark", atMs: s(460), task: "motor-sensory" },
    { kind: "tick", atMs: s(466) },
    { kind: "mark", atMs: s(500), task: "scoop-transfer" },
    { kind: "mark", atMs: s(540), task: "vacuum-mattress" },
    { kind: "mark", atMs: s(560), task: "reassess-after-move" },
    { kind: "mark", atMs: s(570), task: "transport-plan" },
    { kind: "tick", atMs: s(576) },
    { kind: "mark", atMs: s(600), task: "handover-atmist" },
  ],
  phasePath: [
    "scene-arrival",
    "airway",
    "breathing",
    "circulation",
    "shock-care",
    "disability-exposure",
    "packaging",
    "departure",
  ],
  end: { phaseId: "departure", status: "ended", endCause: "finished" },
};

/**
 * The team of `motorcycle-impalement` reaches the patient and opens the airway, but in the
 * circulation it never checks the back or gains access: the instructor lowers the pressure, the
 * systolic stays below 60 mmHg for two minutes, the shock worsens and, untreated for ten
 * minutes, the patient arrests.
 */
const MOTORCYCLE_IMPALEMENT_STRUGGLING: FixtureRun = {
  scenarioId: "motorcycle-impalement",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "mils-first-contact" },
    { kind: "mark", atMs: s(60), task: "general-impression" },
    { kind: "tick", atMs: s(66) },
    { kind: "mark", atMs: s(150), task: "jaw-thrust" },
    { kind: "mark", atMs: s(160), task: "spinal-motion-restriction" },
    { kind: "mark", atMs: s(170), task: "oxygen" },
    { kind: "tick", atMs: s(176) },
    { kind: "mark", atMs: s(200), task: "chest-auscultation" },
    { kind: "mark", atMs: s(210), task: "tension-excluded" },
    { kind: "tick", atMs: s(216) },
    { kind: "tick", atMs: s(230), vitals: { systolic: 55 } },
    { kind: "tick", atMs: s(300), vitals: { systolic: 55 } },
    { kind: "tick", atMs: s(350), vitals: { systolic: 55 } },
    { kind: "tick", atMs: s(356), vitals: { systolic: 55 } },
    { kind: "tick", atMs: s(956) },
    { kind: "tick", atMs: s(962) },
  ],
  phasePath: [
    "scene-arrival",
    "airway",
    "breathing",
    "circulation",
    "shock-worsening",
    "traumatic-arrest",
  ],
  end: { phaseId: "traumatic-arrest", status: "ended", endCause: "finished" },
};

/** The recorded runs of `motorcycle-impalement`. */
export const MOTORCYCLE_IMPALEMENT_FIXTURE_RUNS: readonly FixtureRun[] = [
  MOTORCYCLE_IMPALEMENT_GOOD,
  MOTORCYCLE_IMPALEMENT_STRUGGLING,
];

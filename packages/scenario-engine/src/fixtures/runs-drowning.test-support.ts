import type { FixtureRun } from "./fixture-types.test-support.js";

/** Seconds as milliseconds, so the recorded times read as in a debriefing. */
const s = (seconds: number): number => seconds * 1000;

/**
 * The team of `drowning` ventilates first, dries the chest and applies the pads, confirms PEA,
 * secures the airway and the access and gives adrenaline; the circulation returns with a lung
 * injury, the team titrates the oxygen, ventilates with PEEP and hands the patient over to
 * intensive care.
 */
const DROWNING_GOOD: FixtureRun = {
  scenarioId: "drowning",
  name: "good team",
  steps: [
    { kind: "mark", atMs: s(20), task: "initial-ventilations" },
    { kind: "mark", atMs: s(40), task: "start-cpr" },
    { kind: "mark", atMs: s(70), task: "oxygen-airway" },
    { kind: "mark", atMs: s(90), task: "dry-chest-pads" },
    { kind: "tick", atMs: s(96) },
    { kind: "mark", atMs: s(120), task: "vascular-access" },
    { kind: "mark", atMs: s(130), task: "core-temperature" },
    { kind: "mark", atMs: s(140), task: "no-drainage" },
    { kind: "mark", atMs: s(150), task: "advanced-airway" },
    { kind: "mark", atMs: s(160), task: "reversible-causes" },
    { kind: "mark", atMs: s(170), task: "adrenaline" },
    { kind: "tick", atMs: s(176) },
    { kind: "mark", atMs: s(200), task: "confirm-rosc" },
    { kind: "mark", atMs: s(220), task: "oxygen-titration" },
    { kind: "mark", atMs: s(240), task: "peep-ventilation" },
    { kind: "mark", atMs: s(260), task: "temperature-control" },
    { kind: "twelveLead", atMs: s(280) },
    { kind: "tick", atMs: s(286) },
    { kind: "mark", atMs: s(300), task: "destination" },
    { kind: "mark", atMs: s(320), task: "pre-alert" },
    { kind: "mark", atMs: s(340), task: "reassess" },
    { kind: "tick", atMs: s(346) },
  ],
  phasePath: ["rescued", "pea-als", "rosc", "stabilised", "handover"],
  end: { phaseId: "handover", status: "ended", endCause: "finished" },
};

/** The team of `drowning` compresses without the initial ventilations and never applies the pads: after five minutes the heart is in asystole. */
const DROWNING_STRUGGLING: FixtureRun = {
  scenarioId: "drowning",
  name: "struggling team",
  steps: [
    { kind: "mark", atMs: s(30), task: "start-cpr" },
    { kind: "tick", atMs: s(300) },
    { kind: "tick", atMs: s(306) },
  ],
  phasePath: ["rescued", "asystole"],
  end: { phaseId: "asystole", status: "ended", endCause: "finished" },
};

/** The recorded runs of `drowning`. */
export const DROWNING_FIXTURE_RUNS: readonly FixtureRun[] = [DROWNING_GOOD, DROWNING_STRUGGLING];

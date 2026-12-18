import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { EventLogEntrySchema, RhythmSummarySchema } from "@openresus/protocol";
import type { RhythmSummary } from "@openresus/protocol";
import { findBuiltinScenario } from "@openresus/scenario-engine";
import { foldTimeline, scenarioTimes } from "@openresus/timeline";

import {
  AXIS_HEIGHT,
  BAR_HEIGHT,
  LANE_HEIGHT,
  TOP_MARGIN,
  fittedLabel,
  laneTop,
  lanesHeight,
  lanesOf,
} from "./lane-layout.js";
import { axisLabel, timelineModel } from "./timeline-model.js";

import type { RunClock } from "../shell/run-clock.js";
import type { PresetRhythm } from "./timeline-model.js";

const t = createTranslator({ locale: "en", catalogues }).t;

const RHYTHMS: readonly RhythmSummary[] = [
  RhythmSummarySchema.parse({
    id: "sinus",
    labelKey: "physiology.rhythm.sinus",
    category: "perfusing",
    defaultRateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
  }),
  RhythmSummarySchema.parse({
    id: "vf-coarse",
    labelKey: "physiology.rhythm.vfCoarse",
    category: "nonPerfusing",
    defaultRateBpm: 300,
    rateRange: { minBpm: 150, maxBpm: 300 },
  }),
];

/** The rhythm each preset sets, as `GET /api/presets` lists it; a trend preset sets none. */
const PRESETS: readonly PresetRhythm[] = [
  { id: "vf", rhythmId: "vf-coarse" },
  { id: "rosc", rhythmId: "sinus" },
  { id: "improving" },
];

function entry(seq: number, atMs: number, type: string, payload: object): unknown {
  return { seq, sessionTimeMs: atMs, source: "instructor", type, payload };
}

function items(...entries: readonly unknown[]): ReturnType<typeof foldTimeline> {
  return foldTimeline(entries.map((item) => EventLogEntrySchema.parse(item)));
}

const CLOCK: RunClock = { startedAtMs: 10_000, endedAtMs: null, pauses: [] };

function model(
  entries: ReturnType<typeof items>,
  clock: RunClock = CLOCK,
  nowMs = 190_000,
): ReturnType<typeof timelineModel> {
  return timelineModel({
    t,
    locale: "en",
    items: entries,
    clock,
    nowMs,
    rhythms: RHYTHMS,
    presets: PRESETS,
    currentRhythmId: "sinus",
  });
}

describe("CR-26 timelineModel", () => {
  it("CR-26 has no model before the run started", () => {
    expect(model(items(), { startedAtMs: null, endedAtMs: null, pauses: [] })).toBeUndefined();
  });

  it("CR-26 shows the rhythm at the start first, from the record when it has one, else the snapshot", () => {
    const fromRecord = model(
      items(
        entry(1, 5_000, "setRhythm", { rhythmId: "vf-coarse" }),
        entry(2, 70_000, "setRhythm", { rhythmId: "sinus" }),
      ),
    );
    expect(fromRecord?.rhythms).toEqual([
      { startMs: 0, endMs: 60_000, name: "Ventricular fibrillation (coarse)", perfusing: false },
      { startMs: 60_000, endMs: 180_000, name: "Sinus rhythm", perfusing: true },
    ]);
    const fromSnapshot = model(items());
    expect(fromSnapshot?.rhythms).toEqual([
      { startMs: 0, endMs: 180_000, name: "Sinus rhythm", perfusing: true },
    ]);
  });

  it("CR-26 leaves the lane empty up to the first change when the run started without a rhythm change", () => {
    const result = model(items(entry(1, 70_000, "setRhythm", { rhythmId: "vf-coarse" })));
    // The snapshot (sinus) says nothing about the start, so no span covers 0:00 to 1:00.
    expect(result?.rhythms).toEqual([
      {
        startMs: 60_000,
        endMs: 180_000,
        name: "Ventricular fibrillation (coarse)",
        perfusing: false,
      },
    ]);
  });

  it("CR-26 takes the rhythm of a preset as a change, applied by hand or as a shock outcome", () => {
    const result = model(
      items(
        entry(1, 5_000, "setRhythm", { rhythmId: "sinus" }),
        entry(2, 40_000, "applyPreset", { presetId: "vf", transitionMs: 0 }),
        entry(3, 70_000, "shockOutcomeApplied", {
          shockSeq: 1,
          outcome: { kind: "preset", presetId: "rosc" },
          via: "preset",
        }),
      ),
    );
    expect(result?.rhythms).toEqual([
      { startMs: 0, endMs: 30_000, name: "Sinus rhythm", perfusing: true },
      {
        startMs: 30_000,
        endMs: 60_000,
        name: "Ventricular fibrillation (coarse)",
        perfusing: false,
      },
      { startMs: 60_000, endMs: 180_000, name: "Sinus rhythm", perfusing: true },
    ]);
  });

  it("CR-26 keeps the lane for a preset without a rhythm, a preset applied with its vitals only and an unknown preset", () => {
    const result = model(
      items(
        entry(1, 5_000, "setRhythm", { rhythmId: "vf-coarse" }),
        entry(2, 40_000, "applyPreset", { presetId: "improving", transitionMs: 0 }),
        entry(3, 50_000, "applyPreset", { presetId: "rosc", transitionMs: 0, vitalsOnly: true }),
        entry(4, 60_000, "applyPreset", { presetId: "unknown", transitionMs: 0 }),
      ),
    );
    expect(result?.rhythms.map((span) => span.name)).toEqual(["Ventricular fibrillation (coarse)"]);
  });

  it("CR-26 takes the rhythm a shock outcome applied as a change", () => {
    const result = model(
      items(
        entry(1, 5_000, "setRhythm", { rhythmId: "vf-coarse" }),
        entry(2, 60_000, "shockOutcomeApplied", {
          shockSeq: 1,
          outcome: { kind: "rhythm", rhythmId: "sinus" },
          via: "preset",
        }),
      ),
    );
    expect(result?.rhythms.map((span) => span.name)).toEqual([
      "Ventricular fibrillation (coarse)",
      "Sinus rhythm",
    ]);
  });

  it("CR-26 draws CPR spans, closes an open one at the end and leaves the paused time out", () => {
    const clock: RunClock = {
      startedAtMs: 10_000,
      endedAtMs: null,
      pauses: [{ startMs: 40_000, endMs: 70_000 }],
    };
    const result = model(
      items(
        entry(1, 20_000, "setFlags", { flags: { cprInProgress: true } }),
        entry(2, 100_000, "setFlags", { flags: { cprInProgress: false } }),
        entry(3, 130_000, "setFlags", { flags: { cprInProgress: true } }),
      ),
      clock,
    );
    expect(result?.lengthMs).toBe(150_000);
    expect(result?.cpr).toEqual([
      { startMs: 10_000, endMs: 60_000 },
      { startMs: 90_000, endMs: 150_000 },
    ]);
  });

  it("CR-26 marks shocks, drugs with their name, and ROSC at its time", () => {
    const result = model(
      items(
        entry(1, 40_000, "defibrillate", {
          energyJ: 150,
          synchronized: false,
          shockNumber: 1,
          at: 40_000,
        }),
        entry(2, 50_000, "recordEvent", { catalogueItemId: "adrenaline", doseText: "1 mg" }),
        entry(3, 60_000, "recordEvent", { catalogueItemId: "intubation" }),
        entry(4, 90_000, "recordEvent", { catalogueItemId: "rosc" }),
      ),
    );
    expect(result?.shocks).toEqual([{ atMs: 30_000, name: "" }]);
    expect(result?.drugs).toEqual([{ atMs: 40_000, name: "Adrenaline" }]);
    expect(result?.roscMs).toBe(80_000);
  });

  it("CR-26 ends the axis at the end of an ended run and leaves retracted entries out", () => {
    const result = model(
      items(
        entry(1, 50_000, "recordEvent", { catalogueItemId: "adrenaline" }),
        entry(2, 51_000, "retractEvent", { targetSeq: 1 }),
      ),
      { startedAtMs: 10_000, endedAtMs: 100_000, pauses: [] },
      900_000,
    );
    expect(result?.lengthMs).toBe(90_000);
    expect(result?.drugs).toEqual([]);
  });

  it("CR-26 labels the minutes of the axis", () => {
    expect(axisLabel(0)).toBe("0:00");
    expect(axisLabel(12)).toBe("12:00");
  });
});

describe("DB-01 the lane of the phases", () => {
  const DEFINITION = findBuiltinScenario("als-adult");

  function phase(
    seq: number,
    atMs: number,
    toPhaseId: string,
    cause: string,
    toTitle?: string,
  ): unknown {
    return entry(seq, atMs, "scenarioPhaseEntered", {
      fromPhaseId: null,
      toPhaseId,
      cause,
      scenarioMs: 0,
      ...(toTitle === undefined ? {} : { toTitle: { en: toTitle } }),
    });
  }

  function scenarioModel(...entries: readonly unknown[]): ReturnType<typeof timelineModel> {
    const all = items(...entries);
    const times = scenarioTimes(all);
    return timelineModel({
      t,
      locale: "en",
      items: all,
      clock: CLOCK,
      nowMs: 190_000,
      rhythms: RHYTHMS,
      presets: PRESETS,
      currentRhythmId: "sinus",
      scenario: { instances: times.phases, overrides: times.overrides, definition: DEFINITION },
    });
  }

  it("DB-01 gives a bar to each phase instance with its title, from entry to exit in run time", () => {
    const result = scenarioModel(
      phase(1, 10_000, "vf-first-cycle", "start", "VF – cycle 1"),
      phase(2, 70_000, "vf-second-cycle", "auto"),
    );
    expect(result?.phases).toEqual([
      { startMs: 0, endMs: 60_000, title: "VF – cycle 1", kind: "normal" },
      { startMs: 60_000, endMs: 180_000, title: "vf-second-cycle", kind: "normal" },
    ]);
  });

  it("DB-01 tints a deterioration phase danger and the end of the story ok", () => {
    const result = scenarioModel(
      phase(1, 10_000, "vf-first-cycle", "start"),
      phase(2, 70_000, "asystole", "auto"),
      phase(3, 80_000, "handover", "jump"),
    );
    expect(result?.phases.map((span) => span.kind)).toEqual(["normal", "deterioration", "end"]);
  });

  it("DB-01 ends the last phase at the end of the scenario and puts a tick at each manual change of the patient", () => {
    const result = scenarioModel(
      phase(1, 10_000, "vf-first-cycle", "start"),
      entry(2, 50_000, "scenarioPatientOverridden", { command: "setRhythm", scenarioMs: 40_000 }),
      entry(3, 90_000, "scenarioEnded", { cause: "stopped", scenarioMs: 80_000 }),
    );
    expect(result?.phases.at(-1)?.endMs).toBe(80_000);
    expect(result?.overrides).toEqual([40_000]);
  });

  it("DB-01 has no phase and no tick without a scenario", () => {
    const result = model(items(entry(1, 50_000, "setRhythm", { rhythmId: "sinus" })));
    expect(result?.phases).toEqual([]);
    expect(result?.overrides).toEqual([]);
    expect(result === undefined ? [] : lanesOf(result)).toEqual([
      "rhythm",
      "cpr",
      "shocks",
      "drugs",
    ]);
  });

  it("DB-01 puts the lane Phases above the four lanes and keeps the bars 26 px in lanes of 34 px", () => {
    const result = scenarioModel(phase(1, 10_000, "vf-first-cycle", "start"));
    if (result === undefined) {
      throw new Error("no model");
    }
    const lanes = lanesOf(result);
    expect(lanes).toEqual(["phases", "rhythm", "cpr", "shocks", "drugs"]);
    expect(laneTop(lanes, "phases")).toBe(0);
    expect(laneTop(lanes, "rhythm")).toBe(LANE_HEIGHT);
    expect(lanesHeight(lanes)).toBe(5 * LANE_HEIGHT);
    expect(BAR_HEIGHT).toBe(26);
    expect(LANE_HEIGHT).toBe(34);
    expect(AXIS_HEIGHT + TOP_MARGIN).toBe(40);
  });
});

describe("DB-01 fittedLabel", () => {
  it("DB-01 writes the whole title in a bar that is wide enough", () => {
    expect(fittedLabel("ROSC", 80)).toBe("ROSC");
    expect(fittedLabel("VF – cycle 1", 101)).toBe("VF – cycle 1");
  });

  it("DB-01 cuts a title that does not fit and ends it with an ellipsis", () => {
    expect(fittedLabel("VF – cycle 1", 86)).toBe("VF – cycle…");
    expect(fittedLabel("Asystole", 52)).toBe("Asyst…");
  });

  it("DB-01 leaves a bar too narrow for four characters without a label", () => {
    expect(fittedLabel("Asystole", 30)).toBe("");
    expect(fittedLabel("ROSC", 2)).toBe("");
  });
});

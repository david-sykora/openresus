import { describe, expect, it } from "vitest";

import { CapnogramSampleInputSchema, PlethSampleInputSchema } from "@openresus/waveforms";

import {
  CAPNOGRAM_GOLDEN_SAMPLES,
  CASE_CPR,
  CASE_PACING,
  CHANNEL_DURATION_MS,
  PULSE_GOLDEN_SAMPLES,
  capnogramCases,
  plethCases,
} from "./channel-cases.js";
import { RENDER_SEED } from "./rhythms.js";

import type { ChannelCase } from "./channel-cases.js";

/** What every channel query has: the rhythm. */
interface RhythmInput {
  readonly rhythm: RhythmIdentity;
}

/** What the test reads of a rhythm. */
interface RhythmIdentity {
  readonly id: string;
}

describe("cases of the channels", () => {
  it("covers ten seconds: 1000 samples at 100 Hz and 200 at 20 Hz", () => {
    expect(CHANNEL_DURATION_MS).toBe(10_000);
    expect(PULSE_GOLDEN_SAMPLES).toBe(1000);
    expect(CAPNOGRAM_GOLDEN_SAMPLES).toBe(200);
  });

  it("names the pleth cases normal, no pulse, CPR and paced capture", () => {
    expect(plethCases().map((entry) => entry.name)).toEqual([
      "normal",
      "no-pulse",
      "cpr",
      "paced-capture",
    ]);
  });

  it("names the capnogram cases normal, no pulse and CPR with and without ventilation", () => {
    expect(capnogramCases().map((entry) => entry.name)).toEqual([
      "normal",
      "no-pulse",
      "cpr",
      "cpr-no-ventilation",
    ]);
  });

  it("accepts every case with the schema of its channel", () => {
    for (const entry of plethCases()) {
      expect(PlethSampleInputSchema.safeParse(entry.input).success).toBe(true);
    }
    for (const entry of capnogramCases()) {
      expect(CapnogramSampleInputSchema.safeParse(entry.input).success).toBe(true);
    }
  });

  it("starts every case at session time 0 with the sample count of its channel", () => {
    for (const entry of plethCases()) {
      expect(entry.input.t0Ms).toBe(0);
      expect(entry.input.count).toBe(PULSE_GOLDEN_SAMPLES);
    }
    for (const entry of capnogramCases()) {
      expect(entry.input.t0Ms).toBe(0);
      expect(entry.input.count).toBe(CAPNOGRAM_GOLDEN_SAMPLES);
    }
  });

  it("uses the rhythms sinus, PEA, VF and asystole in the pleth cases", () => {
    const ids = (cases: readonly ChannelCase<RhythmInput>[]): readonly string[] =>
      cases.map((entry) => entry.input.rhythm.id);

    expect(ids(plethCases())).toEqual(["sinus", "pea", "vf", "asystole"]);
  });

  it("gives the no-pulse and CPR cases a rhythm without output", () => {
    const plethNoPulse = plethCases().find((entry) => entry.name === "no-pulse");
    const plethCpr = plethCases().find((entry) => entry.name === "cpr");

    expect(plethNoPulse?.input.rhythm.category).toBe("nonPerfusing");
    expect(plethCpr?.input.rhythm.category).toBe("nonPerfusing");
    expect(plethCpr?.input.cpr).toEqual(CASE_CPR);
  });

  it("paces the paced cases with capture and mechanical capture", () => {
    const paced = plethCases().find((entry) => entry.name === "paced-capture");

    expect(paced?.input.pacing).toEqual(CASE_PACING);
    expect(CASE_PACING.currentMa).toBeGreaterThan(CASE_PACING.captureThresholdMa);
    expect(CASE_PACING.mechanicalCapture).toBe(true);
  });

  it("gives the capnogram cases the seed of the strips and the CPR end-tidal CO2 of the model", () => {
    const cases = capnogramCases();
    const cpr = cases.find((entry) => entry.name === "cpr");
    const quiet = cases.find((entry) => entry.name === "cpr-no-ventilation");

    expect(cases.every((entry) => entry.input.seed === RENDER_SEED)).toBe(true);
    expect(cpr?.input.etco2).toBeCloseTo(10 + 10 * CASE_CPR.quality, 9);
    expect(quiet?.input.rr).toBe(0);
    expect(cases.find((entry) => entry.name === "no-pulse")?.input).toMatchObject({
      rr: 0,
      etco2: 0,
    });
  });

  it("builds the same cases every time", () => {
    expect(JSON.stringify(plethCases())).toBe(JSON.stringify(plethCases()));
    expect(JSON.stringify(capnogramCases())).toBe(JSON.stringify(capnogramCases()));
  });
});

import { describe, expect, it } from "vitest";

import { makeRhythm, rhythmOf } from "../schedule/fixtures.test-support.js";
import { WaveformError } from "../waveform-error.js";
import {
  ALL_FIXTURES,
  RATE_HZ,
  fixtureNamed,
  maxDifference,
  peakToPeak,
  sampleWindow,
} from "./ecg-fixtures.test-support.js";
import { MAX_ECG_SAMPLES } from "./ecg-input.js";
import { ECG_LEADS } from "./ecg-lead.js";
import { createRhythmModel } from "./rhythm-model.js";
import { sampleEcg } from "./sample-ecg.js";

import type { EcgSampleInput } from "./ecg-input.js";
import type { EcgLead } from "./ecg-lead.js";
import type { EcgOverlays } from "./ecg-overlays.js";

const SINUS = rhythmOf(fixtureNamed("sinus"), 31);
const STEP_MS = 1000 / RATE_HZ;

function concat(parts: readonly Float32Array[]): number[] {
  return parts.flatMap((part) => Array.from(part));
}

describe("output format", () => {
  it("returns a Float32Array of count samples at 250 Hz", () => {
    const samples = sampleEcg({ rhythm: SINUS, lead: "II", t0Ms: 0, count: 2500 });

    expect(samples).toBeInstanceOf(Float32Array);
    expect(samples).toHaveLength(2500);
  });

  it("spaces the samples 4 ms apart: a beat shifted by one sample shifts the data by one", () => {
    const early = sampleWindow(SINUS, 1000, 2000);
    const shifted = sampleWindow(SINUS, 1000 + STEP_MS, 2000);

    expect(maxDifference(early.slice(1), shifted.slice(0, -1))).toBeLessThan(1e-6);
  });

  it("returns an empty array for a count of 0", () => {
    expect(sampleEcg({ rhythm: SINUS, lead: "V1", t0Ms: 5, count: 0 })).toHaveLength(0);
  });

  it("honours another sample rate", () => {
    const fast = sampleWindow(SINUS, 0, 1000, "II", { sampleRateHz: 500 });
    const normal = sampleWindow(SINUS, 0, 1000);

    expect(fast).toHaveLength(500);
    expect(normal).toHaveLength(250);
    expect(
      maxDifference(
        fast.filter((_, index) => index % 2 === 0),
        normal,
      ),
    ).toBeLessThan(1e-6);
  });

  it("gives a lead II beat of about 1 mV peak to peak for the reference amplitude", () => {
    expect(peakToPeak(sampleWindow(SINUS, 1000, 1200))).toBeGreaterThan(0.85);
    expect(peakToPeak(sampleWindow(SINUS, 1000, 1200))).toBeLessThan(1.25);
  });

  it("scales the beats with the amplitude of the rhythm", () => {
    const loud = { ...SINUS, amplitudeMv: 2 };
    const quiet = { ...SINUS, amplitudeMv: 0.5 };

    expect(peakToPeak(sampleWindow(loud, 1000, 1200))).toBeGreaterThan(
      3 * peakToPeak(sampleWindow(quiet, 1000, 1200)),
    );
  });

  it("draws nothing but baseline before a beat rhythm starts", () => {
    const later = rhythmOf(fixtureNamed("sinus"), 31, 10_000);

    expect(peakToPeak(sampleWindow(later, 0, 8000))).toBeLessThan(0.08);
    expect(peakToPeak(sampleWindow(later, 10_000, 3000))).toBeGreaterThan(0.8);
  });

  it("starts a beat rhythm with its first P wave on the start time", () => {
    const later = rhythmOf(fixtureNamed("sinus"), 31, 10_000);
    const model = createRhythmModel(later);
    const first = model.schedule.beatsBetween(10_000, 12_000).at(0);

    expect(first?.pWaveAt).toBe(10_000);
    expect(first?.at).toBe(10_160);
  });
});

describe("random access", () => {
  const overlays: EcgOverlays = {
    cpr: { rateCpm: 110, quality: 0.6 },
    motion: { intensity: 0.5 },
    mains: { frequencyHz: 50, amplitudeMv: 0.05 },
    shocks: { shockTimesMs: [4200] },
    pacing: { pulseTimesMs: [2000, 2700, 3400, 5000], currentMa: 70, captureThresholdMa: 60 },
  };
  const t0Ms = 1236;
  const totalCount = 3000;

  function whole(
    input: Pick<EcgSampleInput, "rhythm" | "lead"> & Partial<EcgSampleInput>,
  ): Float32Array {
    return sampleEcg({ t0Ms, count: totalCount, ...input });
  }

  function parts(
    input: Pick<EcgSampleInput, "rhythm" | "lead"> & Partial<EcgSampleInput>,
    cuts: readonly number[],
  ): number[] {
    const bounds = [0, ...cuts, totalCount];
    return concat(
      bounds.slice(1).map((end, index) => {
        const begin = bounds.at(index) ?? 0;
        return sampleEcg({ ...input, t0Ms: t0Ms + begin * STEP_MS, count: end - begin });
      }),
    );
  }

  it.each(ALL_FIXTURES.map((fixture) => [fixture.name] as const))(
    "gives the same samples for %s in one window or in parts, within 1e-6",
    (name) => {
      const rhythm = rhythmOf(fixtureNamed(name), 41);
      for (const lead of ["II", "V2"] as const) {
        const input = { rhythm, lead };

        expect(maxDifference(whole(input), parts(input, [1, 777, 1500, 2999]))).toBeLessThan(1e-6);
      }
    },
  );

  it("gives the same samples with every overlay in one window or in parts", () => {
    for (const name of ["sinus", "vf", "asystole", "atrial flutter 2:1"]) {
      const input = { rhythm: rhythmOf(fixtureNamed(name), 42), lead: "II" as const, overlays };

      expect(maxDifference(whole(input), parts(input, [333, 1200, 2222]))).toBeLessThan(1e-6);
    }
  });

  it("gives the same samples across a rhythm change in one window or in parts", () => {
    const previous = rhythmOf(fixtureNamed("sinus"), 43, 0);
    const rhythm = rhythmOf(fixtureNamed("ventricular tachycardia"), 44, 3000);
    const input = { rhythm, previousRhythm: previous, lead: "V1" as const };

    expect(maxDifference(whole(input), parts(input, [200, 700, 1100, 1800]))).toBeLessThan(1e-6);
  });

  it("gives the same samples when the windows are asked in reverse order", () => {
    const input = {
      rhythm: rhythmOf(fixtureNamed("atrial fibrillation"), 45),
      lead: "II" as const,
    };
    const forward = [0, 1, 2, 3].map((part) =>
      sampleEcg({ ...input, t0Ms: part * 2000, count: 500 }),
    );
    const backward = [3, 2, 1, 0].map((part) =>
      sampleEcg({ ...input, t0Ms: part * 2000, count: 500 }),
    );

    expect(backward.reverse().map((samples) => Array.from(samples))).toEqual(
      forward.map((samples) => Array.from(samples)),
    );
  });

  it("is deterministic: the same input gives identical samples", () => {
    const input = { rhythm: rhythmOf(fixtureNamed("polymorphic vt"), 46), lead: "aVF" as const };

    expect(Array.from(whole(input))).toEqual(Array.from(whole(input)));
  });

  it("draws other samples for another seed", () => {
    const one = sampleWindow(rhythmOf(fixtureNamed("atrial fibrillation"), 1), 0, 4000);
    const other = sampleWindow(rhythmOf(fixtureNamed("atrial fibrillation"), 2), 0, 4000);

    expect(maxDifference(one, other)).toBeGreaterThan(0.01);
  });

  it("reaches far into a long session with the same precision", () => {
    const rhythm = rhythmOf(fixtureNamed("sinus"), 47);
    const late = 3 * 3_600_000;

    expect(peakToPeak(sampleWindow(rhythm, late, 2000))).toBeGreaterThan(0.8);
  });
});

describe("leads", () => {
  const fixtures = ["sinus", "atrial flutter 2:1", "ventricular tachycardia", "paced", "vf"];

  type LeadSamples = ReadonlyMap<EcgLead, readonly number[]>;

  function leadSamples(name: string): LeadSamples {
    const rhythm = rhythmOf(fixtureNamed(name), 51);
    return new Map(
      ECG_LEADS.map((lead) => [lead, Array.from(sampleWindow(rhythm, 500, 4000, lead))]),
    );
  }

  function of(samples: LeadSamples, lead: EcgLead): readonly number[] {
    return samples.get(lead) ?? [];
  }

  it.each(fixtures)("keeps Einthoven's law (I + III = II) for %s in every sample", (name) => {
    const samples = leadSamples(name);
    const [one, two, three] = [of(samples, "I"), of(samples, "II"), of(samples, "III")];

    expect(
      maxDifference(
        one.map((value, index) => value + (three.at(index) ?? 0)),
        two,
      ),
    ).toBeLessThan(1e-5);
  });

  it.each(fixtures)("keeps the augmented leads consistent for %s", (name) => {
    const samples = leadSamples(name);
    const [one, two, three] = [of(samples, "I"), of(samples, "II"), of(samples, "III")];
    const [avr, avl, avf] = [of(samples, "aVR"), of(samples, "aVL"), of(samples, "aVF")];

    expect(
      maxDifference(
        avr.map((value, index) => value + (avl.at(index) ?? 0) + (avf.at(index) ?? 0)),
        new Array<number>(avr.length).fill(0),
      ),
    ).toBeLessThan(1e-5);
    expect(
      maxDifference(
        avr,
        one.map((value, index) => -(value + (two.at(index) ?? 0)) / 2),
      ),
    ).toBeLessThan(1e-5);
    expect(
      maxDifference(
        avf,
        two.map((value, index) => (value + (three.at(index) ?? 0)) / 2),
      ),
    ).toBeLessThan(1e-5);
  });

  it("shows lead aVR inverted against lead II for a sinus rhythm", () => {
    const samples = leadSamples("sinus");
    const strongest = Math.max(...of(samples, "II"));

    expect(strongest).toBeGreaterThan(0.8);
    expect(Math.min(...of(samples, "aVR"))).toBeLessThan(-0.4);
  });

  it("shows the R wave grow from V1 to V5 for a sinus rhythm", () => {
    const samples = leadSamples("sinus");
    const top = (lead: EcgLead): number => Math.max(...of(samples, lead));

    expect(top("V1")).toBeLessThan(top("V3"));
    expect(top("V3")).toBeLessThan(top("V5"));
    expect(Math.min(...of(samples, "V1"))).toBeLessThan(-0.5);
  });

  it("draws every lead differently", () => {
    const samples = leadSamples("sinus");
    const encoded = new Set([...samples.values()].map((values) => values.join(",")));

    expect(encoded.size).toBe(ECG_LEADS.length);
  });
});

/**
 * Where the negative QRS lobe of the VT complex in lead II peaks after the QRS onset: 85 ms at
 * the 180 ms QRS width.
 */
const PEAK_OFFSET_MS = 85;

describe("polymorphic ventricular tachycardia", () => {
  const rhythm = rhythmOf(fixtureNamed("polymorphic vt"), 61);
  const model = createRhythmModel(rhythm);
  const cycle = 10;

  function peakAfter(atMs: number, t0Ms = 0): number {
    const window = sampleWindow(rhythm, t0Ms, 20_000);
    return window.at(Math.round((atMs + PEAK_OFFSET_MS - t0Ms) / STEP_MS)) ?? Number.NaN;
  }

  it("repeats the complex every twist cycle of beats and turns it in between", () => {
    const beats = model.schedule.beatsBetween(2000, 12_000).filter((event) => event.qrsMs > 0);
    const heights = beats.map((event) => peakAfter(event.at));
    const first = beats.at(0)?.beatIndex ?? 0;

    expect(beats.length).toBeGreaterThan(2 * cycle);
    for (const [index, height] of heights.entries()) {
      const same = heights.at(index + cycle);
      if (same !== undefined) {
        expect(Math.abs(height - same)).toBeLessThan(0.1);
      }
    }
    expect(Math.max(...heights.slice(0, cycle))).toBeGreaterThan(0.4);
    expect(Math.min(...heights.slice(0, cycle))).toBeLessThan(-0.4);
    expect(first).toBeGreaterThanOrEqual(0);
  });

  it("draws a beat the same way whichever window it is asked in", () => {
    const beat = model.schedule.beatsBetween(30_000, 31_000).find((event) => event.qrsMs > 0);
    const atMs = beat?.at ?? 0;

    expect(peakAfter(atMs, 25_000)).toBeCloseTo(peakAfter(atMs, 29_000), 6);
  });

  it("follows the twist cycle parameter", () => {
    const quickRhythm = makeRhythm({
      generatorId: "polymorphic-vt",
      params: { qrsMs: 180, twistCycleBeats: 4 },
      rateBpm: 220,
      seed: 61,
    });
    const beats = createRhythmModel(quickRhythm)
      .schedule.beatsBetween(2000, 8000)
      .filter((event) => event.qrsMs > 0);
    const sampled = sampleWindow(quickRhythm, 0, 10_000);
    const heights = beats.map(
      (event) => sampled.at(Math.round((event.at + PEAK_OFFSET_MS) / STEP_MS)) ?? 0,
    );

    expect(Math.abs((heights.at(0) ?? 0) - (heights.at(4) ?? 99))).toBeLessThan(0.1);
    expect(Math.abs((heights.at(0) ?? 0) - (heights.at(2) ?? 0))).toBeGreaterThan(0.5);
  });
});

describe("every rhythm", () => {
  it.each(ALL_FIXTURES.map((fixture) => [fixture.name] as const))(
    "samples %s in all twelve leads with finite values of a plausible size",
    (name) => {
      const rhythm = rhythmOf(fixtureNamed(name), 71);

      for (const lead of ECG_LEADS) {
        const samples = sampleWindow(rhythm, 0, 10_000, lead);

        expect(samples).toHaveLength(2500);
        expect(samples.every((value) => Number.isFinite(value))).toBe(true);
        expect(Math.max(...samples.map(Math.abs))).toBeLessThan(3);
      }
    },
  );

  it("gives asystole nothing but a flat line in every lead", () => {
    const rhythm = rhythmOf(fixtureNamed("asystole"), 72);

    for (const lead of ECG_LEADS) {
      expect(peakToPeak(sampleWindow(rhythm, 0, 30_000, lead))).toBeLessThan(0.08);
    }
  });

  it("draws third-degree block with P waves marching through the escape beats", () => {
    const rhythm = rhythmOf(fixtureNamed("third-degree block"), 73);
    const model = createRhythmModel(rhythm);
    const events = model.schedule.beatsBetween(0, 10_000);

    expect(events.filter((event) => event.kind === "sinus").length).toBeGreaterThan(8);
    expect(events.filter((event) => event.kind === "escape").length).toBeGreaterThan(3);
    expect(peakToPeak(sampleWindow(rhythm, 0, 10_000))).toBeGreaterThan(0.8);
  });

  it("lets the PR intervals before the escape beats take at least three values in 10 s", () => {
    const rhythm = rhythmOf(fixtureNamed("third-degree block"), 73);
    const events = createRhythmModel(rhythm).schedule.beatsBetween(0, 10_000);
    const intervals = events.flatMap((event, index) => {
      if (event.kind !== "escape") {
        return [];
      }
      const lastP = events
        .slice(0, index)
        .filter((earlier) => earlier.kind === "sinus")
        .at(-1);
      return lastP === undefined ? [] : [Math.round(event.at - lastP.at)];
    });

    expect(intervals.length).toBeGreaterThanOrEqual(5);
    expect(new Set(intervals).size).toBeGreaterThanOrEqual(3);
  });
});

describe("invalid input", () => {
  const valid: EcgSampleInput = { rhythm: SINUS, lead: "II", t0Ms: 0, count: 10 };

  function problemOf(input: unknown): WaveformError {
    try {
      sampleEcg(input as EcgSampleInput);
    } catch (error: unknown) {
      if (error instanceof WaveformError) {
        return error;
      }
      throw error;
    }
    throw new Error("sampleEcg accepted the input");
  }

  it.each([
    ["a lead that does not exist", { ...valid, lead: "V9" }],
    ["a negative count", { ...valid, count: -1 }],
    ["a fractional count", { ...valid, count: 2.5 }],
    ["a count above the maximum", { ...valid, count: MAX_ECG_SAMPLES + 1 }],
    ["a sample rate that is too low", { ...valid, sampleRateHz: 10 }],
    ["a sample rate that is too high", { ...valid, sampleRateHz: 5000 }],
    ["a start that is not a number", { ...valid, t0Ms: Number.NaN }],
    ["a missing rhythm", { lead: "II", t0Ms: 0, count: 10 }],
    ["an unknown field", { ...valid, extra: 1 }],
    ["an overlay out of range", { ...valid, overlays: { cpr: { rateCpm: 5, quality: 2 } } }],
    ["a rhythm that violates the protocol", { ...valid, rhythm: { ...SINUS, seed: -1 } }],
  ])("rejects %s with INVALID_SAMPLE_INPUT", (_name, input) => {
    const error = problemOf(input);

    expect(error.code).toBe("INVALID_SAMPLE_INPUT");
    expect(error.message.length).toBeGreaterThan(0);
  });

  it("rejects a window longer than the schedule can serve", () => {
    const error = problemOf({ ...valid, count: 950_000 });

    expect(error.code).toBe("INVALID_SAMPLE_INPUT");
    expect(error.message).toContain("too long");
  });

  it("rejects a previous rhythm that starts after the current one", () => {
    const error = problemOf({
      ...valid,
      rhythm: rhythmOf(fixtureNamed("sinus"), 1, 1000),
      previousRhythm: rhythmOf(fixtureNamed("svt"), 2, 5000),
    });

    expect(error.code).toBe("INVALID_SAMPLE_INPUT");
    expect(error.message).toContain("previous rhythm");
  });

  it("passes on the errors of the schedule for a rhythm it cannot draw", () => {
    const broken = makeRhythm({ generatorId: "no-such-generator", params: {}, rateBpm: 60 });

    expect(() => sampleEcg({ ...valid, rhythm: broken })).toThrow(WaveformError);
  });
});

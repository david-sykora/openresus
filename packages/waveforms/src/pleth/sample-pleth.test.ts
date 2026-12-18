import { describe, expect, it } from "vitest";

import {
  PULSE_RATE_HZ,
  SEED,
  asystole,
  fibrillation,
  maxDifference,
  pea,
  peaksAbove,
  rhythmNamed,
  sinus,
} from "../pulse/pulse-fixtures.test-support.js";
import { createBeatSchedule } from "../schedule/create-beat-schedule.js";
import { codeOf } from "../schedule/schedule-helpers.test-support.js";
import { PLETH_SAMPLE_RATE_HZ } from "./pleth-input.js";
import { CPR_PLETH_HEIGHT, samplePleth } from "./sample-pleth.js";

import type { PlethSampleInput } from "./pleth-input.js";

const STEP_MS = 1000 / PULSE_RATE_HZ;
const INDEX = 2;
/** Highest perfusion index of the snapshot (percent). */
const MAX_PERFUSION_INDEX_PERCENT = 20;

function pleth(
  overrides: Partial<PlethSampleInput> & Pick<PlethSampleInput, "rhythm">,
): Float32Array {
  return samplePleth({ perfusionIndex: INDEX, t0Ms: 0, count: 1000, ...overrides });
}

/** Time from the foot of a pulse to its peak: 0.15 of the beat, within 80 to 180 ms. */
function riseMs(intervalMs: number): number {
  return Math.min(Math.max(0.15 * intervalMs, 80), 180);
}

function qrsOnsets(name: string, untilMs: number): readonly number[] {
  return createBeatSchedule(rhythmNamed(name))
    .beatsBetween(0, untilMs)
    .filter((event) => event.qrsMs > 0)
    .map((event) => event.at);
}

describe("output format", () => {
  it("returns a Float32Array of count samples at 100 Hz", () => {
    const samples = pleth({ rhythm: sinus(), count: 700 });

    expect(PLETH_SAMPLE_RATE_HZ).toBe(100);
    expect(samples).toBeInstanceOf(Float32Array);
    expect(samples).toHaveLength(700);
  });

  it("returns an empty array for a count of 0", () => {
    expect(pleth({ rhythm: sinus(), count: 0 })).toHaveLength(0);
  });

  it("honours another sample rate", () => {
    const fast = pleth({ rhythm: sinus(), count: 400, sampleRateHz: 200 });
    const normal = pleth({ rhythm: sinus(), count: 200 });

    expect(
      maxDifference(
        fast.filter((_, index) => index % 2 === 0),
        normal,
      ),
    ).toBeLessThan(1e-5);
  });
});

describe("one pulse for every conducted beat", () => {
  it("puts one pulse peak after every QRS of a perfusing rhythm", () => {
    const samples = pleth({ rhythm: sinus(), count: 2000 });
    const peaks = peaksAbove(samples, INDEX / 2)
      // A pulse that is already running at the first sample (steady state) has its peak before the window.
      .filter((index) => index > 0)
      .map((index) => index * STEP_MS)
      .filter((at) => at < 19_800);
    const onsets = qrsOnsets("sinus", 21_000);
    const expected = onsets
      .map((onset, index) => onset + 200 + riseMs((onsets.at(index + 1) ?? Infinity) - onset))
      .filter((at) => at < 19_800);

    expect(peaks).toHaveLength(expected.length);
    for (const [index, at] of expected.entries()) {
      expect(Math.abs((peaks.at(index) ?? Infinity) - at)).toBeLessThanOrEqual(STEP_MS);
    }
  });

  it("delays the foot of the pulse about 200 ms after the R wave", () => {
    const samples = pleth({ rhythm: sinus(), count: 1000 });
    const [onset = 0] = qrsOnsets("sinus", 10_000).filter((at) => at > 2000);
    const window = Array.from(samples).slice(
      Math.round(onset / STEP_MS),
      Math.round((onset + 380) / STEP_MS),
    );
    const foot = window.indexOf(Math.min(...window));

    expect(foot * STEP_MS).toBeGreaterThanOrEqual(190);
    expect(foot * STEP_MS).toBeLessThanOrEqual(240);
  });

  it("gives no pulse for a P wave without a QRS (dropped beat of a block)", () => {
    const block = rhythmNamed("mobitz II");
    const samples = pleth({ rhythm: block, count: 2000 });
    const events = createBeatSchedule(block).beatsBetween(0, 20_000);

    const peaks = peaksAbove(samples, INDEX / 2).length;
    const conducted = events.filter((event) => event.qrsMs > 0 && event.at < 19_000).length;

    expect(events.some((event) => event.qrsMs === 0)).toBe(true);
    expect(peaks).toBeGreaterThanOrEqual(conducted - 1);
    expect(peaks).toBeLessThanOrEqual(conducted + 1);
  });

  it("follows the beat to beat intervals of an irregular rhythm", () => {
    const samples = pleth({ rhythm: rhythmNamed("atrial fibrillation"), count: 2000 });
    const peaks = peaksAbove(samples, INDEX / 2);
    const intervals = peaks.slice(1).map((peak, index) => peak - (peaks.at(index) ?? 0));

    expect(new Set(intervals).size).toBeGreaterThan(3);
  });

  it("gives every ventricular beat of a perfusing tachycardia a pulse", () => {
    const tachycardia = rhythmNamed("ventricular tachycardia");
    const samples = pleth({ rhythm: tachycardia, count: 1500 });
    const expected = qrsOnsets("ventricular tachycardia", 15_000).filter((at) => at < 14_000);

    expect(peaksAbove(samples, INDEX / 4).length).toBeGreaterThanOrEqual(expected.length - 1);
  });
});

describe("shape and amplitude", () => {
  it("reaches the perfusion index at the peak and 0 at the foot", () => {
    const samples = pleth({ rhythm: sinus(), count: 1000 });

    expect(Math.max(...samples)).toBeCloseTo(INDEX, 2);
    expect(Math.min(...samples)).toBe(0);
  });

  it("scales linearly with the perfusion index", () => {
    const small = pleth({ rhythm: sinus(), perfusionIndex: 1 });
    const large = pleth({ rhythm: sinus(), perfusionIndex: 6 });

    expect(
      maxDifference(
        small.map((value) => value * 6),
        large,
      ),
    ).toBeLessThan(1e-5);
  });

  it("reaches the highest perfusion index the protocol allows", () => {
    const samples = pleth({ rhythm: sinus(), perfusionIndex: MAX_PERFUSION_INDEX_PERCENT });

    expect(Math.max(...samples)).toBeCloseTo(MAX_PERFUSION_INDEX_PERCENT, 1);
  });

  it("shows a dicrotic notch: after the peak the trace dips and rises again before the foot", () => {
    const samples = Array.from(pleth({ rhythm: sinus(), count: 1000 }));
    const [onset = 0] = qrsOnsets("sinus", 10_000).filter((at) => at > 2000);
    const first = Math.round((onset + 200) / STEP_MS);
    const cycle = samples.slice(first, first + 60);
    const peak = cycle.indexOf(Math.max(...cycle));
    const notch = cycle.findIndex(
      (value, index) =>
        index > peak && value <= (cycle.at(index - 1) ?? 0) && value < (cycle.at(index + 1) ?? 0),
    );
    const wave = Math.max(...cycle.slice(notch));

    expect(notch).toBeGreaterThan(peak + 2);
    expect(cycle.at(notch) ?? 1).toBeLessThan(0.8 * INDEX);
    expect(cycle.at(notch) ?? 0).toBeGreaterThan(0.7 * INDEX);
    expect(wave).toBeGreaterThan((cycle.at(notch) ?? 1) + 0.02);
  });

  it("is flat at 0 for a perfusion index of 0 and for none", () => {
    expect(Math.max(...pleth({ rhythm: sinus(), perfusionIndex: 0 }))).toBe(0);
    expect(Math.max(...pleth({ rhythm: sinus(), perfusionIndex: null }))).toBe(0);
  });
});

describe("steady state of a perfusing rhythm", () => {
  it("shows full pulses from the first sample, without a ramp up", () => {
    const first = pleth({ rhythm: sinus(), count: 300 });
    const peaks = peaksAbove(first, 0.8 * INDEX);

    expect(peaks.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...first.slice(0, 100))).toBeGreaterThan(0.95 * INDEX);
    expect(Math.min(...first)).toBeGreaterThanOrEqual(0);
  });

  it("shows full pulses before the start of a rhythm that starts later", () => {
    const samples = pleth({ rhythm: sinus(10_000), t0Ms: 9000, count: 400 });
    const early = samples.slice(0, 100);

    expect(Math.max(...early)).toBeGreaterThan(0.95 * INDEX);
    expect(peaksAbove(samples, 0.8 * INDEX).length).toBeGreaterThanOrEqual(4);
  });

  it("keeps every pulse of a change between perfusing rhythms at full height", () => {
    const tachycardia = { ...sinus(8000), rateBpm: 130 };
    const samples = pleth({ rhythm: tachycardia, previousRhythm: sinus(), t0Ms: 5000, count: 600 });

    expect(peaksAbove(samples, 0.9 * INDEX).length).toBeGreaterThanOrEqual(8);
    expect(Math.min(...samples)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...samples)).toBeLessThanOrEqual(INDEX + 1e-4);
  });
});

describe("rhythms without a pulse", () => {
  it.each([
    ["pulseless electrical activity", pea()],
    ["ventricular fibrillation", fibrillation()],
    ["asystole", asystole()],
    ["pulseless ventricular tachycardia", rhythmNamed("ventricular tachycardia", "nonPerfusing")],
  ])("is flat for %s", (_, rhythm) => {
    const samples = pleth({ rhythm, perfusionIndex: 4 });

    expect(Math.min(...samples)).toBe(0);
    expect(Math.max(...samples)).toBe(0);
  });

  it("stops the pulses at the next beat of the old rhythm after a rhythm change to PEA", () => {
    const samples = pleth({
      rhythm: pea(5000),
      previousRhythm: sinus(),
      count: 1600,
    });
    const last = peaksAbove(samples, INDEX / 2).at(-1) ?? 0;

    expect(last * STEP_MS).toBeGreaterThan(4000);
    expect(last * STEP_MS).toBeLessThan(6500);
    expect(Math.max(...samples.slice(Math.ceil(7000 / STEP_MS)))).toBe(0);
  });

  it("starts the pulses after a change from fibrillation to a perfusing rhythm", () => {
    const samples = pleth({ rhythm: sinus(5000), previousRhythm: fibrillation(), count: 1600 });

    expect(Math.max(...samples.slice(0, Math.floor(5000 / STEP_MS)))).toBe(0);
    expect(Math.max(...samples.slice(Math.ceil(7000 / STEP_MS)))).toBeGreaterThan(1.5);
  });
});

describe("compressions", () => {
  const CPR = { rateCpm: 110, quality: 1 } as const;

  it("gives a pulse for every compression when there is no rhythm pulse", () => {
    const samples = pleth({ rhythm: pea(), count: 3000, cpr: CPR });
    const peaks = peaksAbove(samples, CPR_PLETH_HEIGHT / 3);

    expect(peaks).toHaveLength(Math.floor((30_000 * 110) / 60_000));
  });

  it("spaces the pulses by the compression period", () => {
    const samples = pleth({ rhythm: pea(), count: 3000, cpr: { rateCpm: 100, quality: 1 } });
    const peaks = peaksAbove(samples, CPR_PLETH_HEIGHT / 3).map((index) => index * STEP_MS);
    const spacing = peaks.slice(1).map((peak, index) => peak - (peaks.at(index) ?? 0));

    for (const gap of spacing) {
      expect(Math.abs(gap - 600)).toBeLessThanOrEqual(150);
    }
    expect(spacing.reduce((sum, gap) => sum + gap, 0) / spacing.length).toBeCloseTo(600, -1);
  });

  it("sizes the pulses from the quality and the compression, far below a heartbeat", () => {
    const strong = pleth({ rhythm: pea(), cpr: { rateCpm: 110, quality: 1 } });
    const weak = pleth({ rhythm: pea(), cpr: { rateCpm: 110, quality: 0.4 } });
    const none = pleth({ rhythm: pea(), cpr: { rateCpm: 110, quality: 0 } });

    expect(Math.max(...strong)).toBeLessThan(INDEX / 2);
    expect(Math.max(...strong)).toBeGreaterThan(CPR_PLETH_HEIGHT * 0.8);
    expect(
      maxDifference(
        strong.map((value) => value * 0.4),
        weak,
      ),
    ).toBeLessThan(1e-5);
    expect(Math.max(...none)).toBe(0);
  });

  it("does not depend on the perfusion index without a beat", () => {
    const low = pleth({ rhythm: asystole(), perfusionIndex: 0, cpr: CPR });
    const nothing = pleth({ rhythm: asystole(), perfusionIndex: null, cpr: CPR });

    expect(maxDifference(low, nothing)).toBe(0);
    expect(Math.max(...low)).toBeGreaterThan(0.3);
  });

  it("takes the higher of the beat and the compression where they overlap", () => {
    const both = pleth({ rhythm: sinus(), cpr: CPR });
    const beats = pleth({ rhythm: sinus() });
    const pushes = pleth({ rhythm: pea(), cpr: CPR });

    expect(
      maxDifference(
        both,
        beats.map((value, index) => Math.max(value, pushes.at(index) ?? 0)),
      ),
    ).toBe(0);
  });
});

describe("pacing", () => {
  const PULSES = Array.from({ length: 6 }, (_, index) => 1000 + index * 1000);

  function paced(mechanicalCapture: boolean, currentMa = 80): Float32Array {
    return pleth({
      rhythm: asystole(),
      count: 800,
      pacing: { pulseTimesMs: PULSES, currentMa, captureThresholdMa: 70, mechanicalCapture },
    });
  }

  it("gives a pulse for every captured complex when the heart contracts", () => {
    const peaks = peaksAbove(paced(true), INDEX / 2).map((index) => index * STEP_MS);

    expect(peaks).toHaveLength(6);
    for (const [index, at] of PULSES.entries()) {
      expect(Math.abs((peaks.at(index) ?? 0) - (at + 40 + 200 + riseMs(1000)))).toBeLessThanOrEqual(
        STEP_MS,
      );
    }
  });

  it("stays flat for electrical capture without mechanical capture", () => {
    expect(Math.max(...paced(false))).toBe(0);
  });

  it("stays flat below the capture threshold", () => {
    expect(Math.max(...paced(true, 40))).toBe(0);
  });
});

describe("random access and determinism", () => {
  const CASES: readonly (readonly [string, PlethSampleInput])[] = [
    ["normal", { rhythm: sinus(), perfusionIndex: 3, t0Ms: 0, count: 4000 }],
    [
      "cpr",
      {
        rhythm: pea(),
        perfusionIndex: 3,
        t0Ms: 0,
        count: 4000,
        cpr: { rateCpm: 110, quality: 0.8 },
      },
    ],
    [
      "change",
      { rhythm: pea(9000), previousRhythm: sinus(), perfusionIndex: 3, t0Ms: 0, count: 4000 },
    ],
  ];

  it.each(CASES)("gives the same samples for %s in two calls", (_, input) => {
    expect(Array.from(samplePleth(input))).toEqual(Array.from(samplePleth(input)));
  });

  it.each(CASES)("gives the same samples for %s when the window is split", (_, input) => {
    const whole = samplePleth(input);
    const cuts = [0, 777, 1500, 2901, input.count];
    const parts = cuts.slice(1).map((end, index) => {
      const start = cuts.at(index) ?? 0;
      return samplePleth({ ...input, t0Ms: start * STEP_MS, count: end - start });
    });

    expect(
      maxDifference(Float32Array.from(parts.flatMap((part) => Array.from(part))), whole),
    ).toBeLessThan(1e-5);
  });

  it.each(CASES)("gives the same samples for %s in any order of the queries", (_, input) => {
    const reversed = [3000, 1000, 0, 2000].map((start) =>
      samplePleth({ ...input, t0Ms: start * STEP_MS, count: 1000 }),
    );
    const whole = samplePleth(input);

    for (const [slot, start] of [3000, 1000, 0, 2000].entries()) {
      expect(
        maxDifference(reversed.at(slot) ?? new Float32Array(0), whole.slice(start, start + 1000)),
      ).toBeLessThan(1e-5);
    }
  });

  it("does not depend on the time the first sample is asked for (late window)", () => {
    const late = samplePleth({ rhythm: sinus(), perfusionIndex: 3, t0Ms: 3_600_000, count: 500 });
    const later = samplePleth({
      rhythm: sinus(),
      perfusionIndex: 3,
      t0Ms: 3_600_000 + 250 * STEP_MS,
      count: 250,
    });

    expect(maxDifference(late.slice(250), later)).toBeLessThan(1e-5);
  });

  it("moves the pulses when the seed changes (irregular rhythm)", () => {
    const first = pleth({
      rhythm: rhythmNamed("atrial fibrillation", "perfusing", SEED),
      count: 2000,
    });
    const second = pleth({
      rhythm: rhythmNamed("atrial fibrillation", "perfusing", SEED + 1),
      count: 2000,
    });

    expect(maxDifference(first, second)).toBeGreaterThan(0.5);
  });
});

describe("invalid input", () => {
  const OK = { rhythm: sinus(), perfusionIndex: 2, t0Ms: 0, count: 10 } as const;

  it("rejects a perfusion index outside the range of the protocol", () => {
    expect(codeOf(() => samplePleth({ ...OK, perfusionIndex: -0.1 }))).toBe("INVALID_SAMPLE_INPUT");
    expect(
      codeOf(() => samplePleth({ ...OK, perfusionIndex: MAX_PERFUSION_INDEX_PERCENT + 0.1 })),
    ).toBe("INVALID_SAMPLE_INPUT");
  });

  it("rejects a negative count, a count that is not an integer and one that is too large", () => {
    expect(codeOf(() => samplePleth({ ...OK, count: -1 }))).toBe("INVALID_SAMPLE_INPUT");
    expect(codeOf(() => samplePleth({ ...OK, count: 1.5 }))).toBe("INVALID_SAMPLE_INPUT");
    expect(codeOf(() => samplePleth({ ...OK, count: 2_000_000 }))).toBe("INVALID_SAMPLE_INPUT");
  });

  it("rejects a window longer than the beat schedule allows", () => {
    expect(codeOf(() => samplePleth({ ...OK, count: 900_000, sampleRateHz: 10 }))).toBe(
      "INVALID_SAMPLE_INPUT",
    );
  });

  it("rejects a sample rate outside 5 to 1000 Hz and unknown fields", () => {
    expect(codeOf(() => samplePleth({ ...OK, sampleRateHz: 1 }))).toBe("INVALID_SAMPLE_INPUT");
    expect(codeOf(() => samplePleth({ ...OK, sampleRateHz: 5000 }))).toBe("INVALID_SAMPLE_INPUT");
    const extra = { ...OK, lead: "II" };
    expect(codeOf(() => samplePleth(extra))).toBe("INVALID_SAMPLE_INPUT");
  });

  it("rejects a previous rhythm that starts after the current rhythm", () => {
    expect(
      codeOf(() => samplePleth({ ...OK, rhythm: sinus(1000), previousRhythm: sinus(2000) })),
    ).toBe("INVALID_SAMPLE_INPUT");
  });

  it("rejects a CPR overlay with a rate outside the range", () => {
    expect(codeOf(() => samplePleth({ ...OK, cpr: { rateCpm: 10, quality: 1 } }))).toBe(
      "INVALID_SAMPLE_INPUT",
    );
  });
});

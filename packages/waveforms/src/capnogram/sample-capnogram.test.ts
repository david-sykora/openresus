import { describe, expect, it } from "vitest";

import { SEED, maxDifference, peaksAbove } from "../pulse/pulse-fixtures.test-support.js";
import { codeOf } from "../schedule/schedule-helpers.test-support.js";
import { createBreathSchedule } from "./breath-schedule.js";
import { CAPNOGRAM_SAMPLE_RATE_HZ, parseCapnogramInput } from "./capnogram-input.js";
import { PLATEAU_START_SHARE } from "./capnogram-shape.js";
import { CPR_PLATEAU_DIP_SHARE, sampleCapnogram } from "./sample-capnogram.js";

import type { CapnogramSampleInput } from "./capnogram-input.js";

const STEP_MS = 1000 / CAPNOGRAM_SAMPLE_RATE_HZ;
const ETCO2 = 38;
const BASE = { seed: SEED, startedAtMs: 0, rr: 16, etco2: ETCO2, t0Ms: 0, count: 1200 } as const;

function capnogram(overrides: Partial<CapnogramSampleInput> = {}): Float32Array {
  return sampleCapnogram({ ...BASE, ...overrides });
}

function localMaxima(values: readonly number[], above: number): readonly number[] {
  return values.flatMap((value, index) =>
    value > above &&
    value >= (values.at(index - 1) ?? Infinity) &&
    value > (values.at(index + 1) ?? Infinity)
      ? [index]
      : [],
  );
}

describe("output format", () => {
  it("returns a Float32Array of count samples at 20 Hz", () => {
    const samples = capnogram({ count: 300 });

    expect(CAPNOGRAM_SAMPLE_RATE_HZ).toBe(20);
    expect(samples).toBeInstanceOf(Float32Array);
    expect(samples).toHaveLength(300);
  });

  it("returns an empty array for a count of 0", () => {
    expect(capnogram({ count: 0 })).toHaveLength(0);
  });

  it("honours another sample rate", () => {
    const fast = capnogram({ count: 800, sampleRateHz: 40 });
    const normal = capnogram({ count: 400 });

    expect(
      maxDifference(
        fast.filter((_, index) => index % 2 === 0),
        normal,
      ),
    ).toBeLessThan(1e-4);
  });
});

describe("breaths", () => {
  it("gives one breath for each 60000 / rr milliseconds", () => {
    const samples = capnogram({ count: 1200 });

    expect(peaksAbove(samples, ETCO2 / 2).length).toBeGreaterThanOrEqual(15);
    expect(peaksAbove(samples, ETCO2 / 2).length).toBeLessThanOrEqual(17);
  });

  it("follows the respiratory rate", () => {
    const slow = peaksAbove(capnogram({ rr: 6, count: 1200 }), ETCO2 / 2).length;
    const fast = peaksAbove(capnogram({ rr: 30, count: 1200 }), ETCO2 / 2).length;

    expect(slow).toBeGreaterThanOrEqual(5);
    expect(slow).toBeLessThanOrEqual(7);
    expect(fast).toBeGreaterThanOrEqual(29);
    expect(fast).toBeLessThanOrEqual(31);
  });

  it("starts the first breath at the start of the patient's breathing and is flat before it", () => {
    const samples = capnogram({ startedAtMs: 4000, count: 400 });

    expect(Math.max(...samples.slice(0, 80))).toBe(0);
    expect(samples.at(Math.round((4000 + 400) / STEP_MS)) ?? 0).toBeGreaterThan(ETCO2 * 0.5);
  });

  it("jitters the breath to breath interval with the seed", () => {
    const peaks = peaksAbove(capnogram({ count: 6000 }), ETCO2 / 2);
    const gaps = peaks.slice(1).map((peak, index) => peak - (peaks.at(index) ?? 0));

    expect(new Set(gaps).size).toBeGreaterThan(3);
    expect(Math.min(...gaps) * STEP_MS).toBeGreaterThan(0.7 * 3750);
    expect(Math.max(...gaps) * STEP_MS).toBeLessThan(1.3 * 3750);
  });

  it("moves the breaths when the seed changes", () => {
    expect(maxDifference(capnogram(), capnogram({ seed: SEED + 1 }))).toBeGreaterThan(5);
  });
});

describe("phases of a breath", () => {
  const SCHEDULE = createBreathSchedule({ seed: SEED, startedAtMs: 0, rr: 16 });
  const cycle = SCHEDULE.cycleAt(7000);
  const startMs = cycle?.startMs ?? 0;
  const endMs = cycle?.endMs ?? 0;
  const samples = capnogram({
    t0Ms: startMs - 500,
    count: Math.ceil((endMs - startMs + 1000) / STEP_MS),
  });

  function at(timeMs: number): number {
    return samples.at(Math.round((timeMs - (startMs - 500)) / STEP_MS)) ?? Infinity;
  }

  it("rests at the baseline before the upstroke", () => {
    expect(at(startMs - 200)).toBeCloseTo(0, 5);
    expect(at(startMs)).toBeCloseTo(0, 1);
  });

  it("rises in the upstroke from the baseline to the plateau", () => {
    expect(at(startMs + 50)).toBeGreaterThan(0.05 * ETCO2);
    expect(at(startMs + 50)).toBeLessThan(at(startMs + 100));
    expect(at(startMs + 100)).toBeLessThan(at(startMs + 200));
    expect(at(startMs + 200)).toBeLessThan(PLATEAU_START_SHARE * ETCO2);
    expect(at(startMs + 300)).toBeGreaterThan(PLATEAU_START_SHARE * ETCO2 - 1);
  });

  it("has a plateau that rises slightly towards the end-tidal CO2", () => {
    const early = at(startMs + 400);
    const late = at(startMs + 0.5 * (endMs - startMs) - 50);

    expect(early).toBeGreaterThan(PLATEAU_START_SHARE * ETCO2 - 0.1);
    expect(late).toBeGreaterThan(early);
    expect(late).toBeLessThanOrEqual(ETCO2);
    expect(late).toBeGreaterThan(0.98 * ETCO2);
  });

  it("falls in the downstroke and rests at the baseline until the next breath", () => {
    const exhaleEnd = startMs + 0.5 * (endMs - startMs);

    expect(at(exhaleEnd + 100)).toBeLessThan(0.9 * ETCO2);
    expect(at(exhaleEnd + 100)).toBeGreaterThan(0);
    expect(at(exhaleEnd + 400)).toBeCloseTo(0, 5);
    expect(at(endMs - 100)).toBeCloseTo(0, 5);
  });

  it("puts the plateau at the end-tidal CO2 of the snapshot", () => {
    for (const etco2 of [15, 38, 60]) {
      const trace = capnogram({ etco2, count: 2400 });

      expect(Math.max(...trace)).toBeGreaterThan(0.97 * etco2);
      expect(Math.max(...trace)).toBeLessThanOrEqual(etco2 + 1e-4);
    }
  });

  it("never drops below the baseline", () => {
    expect(Math.min(...capnogram({ count: 2400 }))).toBe(0);
  });

  it("scales linearly with the end-tidal CO2", () => {
    const small = capnogram({ etco2: 10 });
    const large = capnogram({ etco2: 40 });

    expect(
      maxDifference(
        small.map((value) => value * 4),
        large,
      ),
    ).toBeLessThan(1e-4);
  });
});

describe("no breathing", () => {
  it.each([
    ["a respiratory rate of 0", { rr: 0 }],
    ["no respiratory rate", { rr: null }],
    ["an end-tidal CO2 of 0", { etco2: 0 }],
    ["no end-tidal CO2", { etco2: null }],
  ] as const)("is flat at 0 for %s", (_, overrides) => {
    const samples = capnogram(overrides);

    expect(Math.min(...samples)).toBe(0);
    expect(Math.max(...samples)).toBe(0);
  });
});

describe("compressions", () => {
  const CPR = { rateCpm: 110, quality: 1 } as const;
  const SLOW = { rr: 10, count: 1200, etco2: 20 } as const;

  it("does not change a trace for compressions of quality 0", () => {
    const quiet = capnogram({ ...SLOW, cpr: { rateCpm: 110, quality: 0 } });

    expect(maxDifference(quiet, capnogram(SLOW))).toBe(0);
  });

  it("puts small oscillations at the compression rate on the plateau", () => {
    const samples = Array.from(capnogram({ ...SLOW, cpr: CPR }));
    const plain = Array.from(capnogram(SLOW));
    const cycle = createBreathSchedule({ seed: SEED, startedAtMs: 0, rr: 10 }).cycleAt(12_000);
    const from = Math.round(((cycle?.startMs ?? 0) + 800) / STEP_MS);
    const to = Math.round(((cycle?.startMs ?? 0) + 0.5 * 6000 - 100) / STEP_MS);
    const plateau = samples.slice(from, to);

    expect(localMaxima(plateau, 0).length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...plateau) - Math.min(...plateau)).toBeGreaterThan(0.03 * 20);
    expect(Math.max(...plain.slice(from, to)) - Math.min(...plain.slice(from, to))).toBeLessThan(
      (1 - PLATEAU_START_SHARE) * 20 + 1e-3,
    );
  });

  it("keeps the oscillation small: the dips stay within their share of the end-tidal CO2", () => {
    const withCpr = capnogram({ ...SLOW, cpr: CPR });
    const plain = capnogram(SLOW);
    const deepest = Math.max(...plain.map((value, index) => value - (withCpr.at(index) ?? 0)));

    expect(deepest).toBeLessThanOrEqual(CPR_PLATEAU_DIP_SHARE * 20 + 1e-4);
    expect(deepest).toBeGreaterThan(0.5 * CPR_PLATEAU_DIP_SHARE * 20);
    expect(Math.max(...withCpr)).toBeLessThanOrEqual(20 + 1e-4);
  });

  it("gives a small pulse for every compression when the patient does not breathe", () => {
    const samples = capnogram({ rr: 0, etco2: 15, cpr: CPR, count: 1200 });
    const pulseMm = CPR_PLATEAU_DIP_SHARE * 15;
    const peaks = peaksAbove(samples, pulseMm * 0.3);

    expect(peaks.length).toBeGreaterThanOrEqual(Math.floor((60_000 * 110) / 60_000) - 2);
    expect(peaks.length).toBeLessThanOrEqual(Math.ceil((60_000 * 110) / 60_000) + 1);
    expect(Math.max(...samples)).toBeLessThanOrEqual(pulseMm + 1e-4);
    expect(Math.max(...samples)).toBeGreaterThan(0.5 * pulseMm);
    expect(Math.min(...samples)).toBe(0);
  });

  it("keeps the compression pulses without breaths as small as the dips of a plateau, far below the end-tidal CO2", () => {
    for (const quality of [0.3, 0.8, 1]) {
      const samples = capnogram({ rr: 0, etco2: 18, cpr: { rateCpm: 110, quality }, count: 600 });

      expect(Math.max(...samples), `quality ${String(quality)}`).toBeLessThanOrEqual(
        CPR_PLATEAU_DIP_SHARE * 18 + 1e-4,
      );
    }
  });

  it("spaces the compression pulses by the compression period", () => {
    const samples = capnogram({ rr: 0, etco2: 15, cpr: { rateCpm: 100, quality: 1 }, count: 1200 });
    const peaks = peaksAbove(samples, CPR_PLATEAU_DIP_SHARE * 15 * 0.3).map(
      (index) => index * STEP_MS,
    );
    const gaps = peaks.slice(1).map((peak, index) => peak - (peaks.at(index) ?? 0));

    expect(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length).toBeCloseTo(600, -1);
  });

  it("is flat without breaths and without compression quality", () => {
    const samples = capnogram({ rr: 0, etco2: 15, cpr: { rateCpm: 110, quality: 0 } });

    expect(Math.max(...samples)).toBe(0);
  });

  it("is flat at 0 without breaths when nothing is exhaled, even with compressions", () => {
    expect(Math.max(...capnogram({ rr: 0, etco2: 0, cpr: CPR }))).toBe(0);
    expect(Math.max(...capnogram({ rr: null, etco2: null, cpr: CPR }))).toBe(0);
  });
});

describe("random access and determinism", () => {
  const CASES: readonly (readonly [string, CapnogramSampleInput])[] = [
    ["normal", { ...BASE, count: 4000 }],
    ["cpr", { ...BASE, count: 4000, rr: 10, cpr: { rateCpm: 110, quality: 0.8 } }],
    [
      "cpr without ventilation",
      { ...BASE, count: 4000, rr: 0, cpr: { rateCpm: 110, quality: 0.8 } },
    ],
    ["late start", { ...BASE, count: 4000, startedAtMs: 123_456 }],
  ];

  it.each(CASES)("gives the same samples for %s in two calls", (_, input) => {
    expect(Array.from(sampleCapnogram(input))).toEqual(Array.from(sampleCapnogram(input)));
  });

  it.each(CASES)("gives the same samples for %s when the window is split", (_, input) => {
    const whole = sampleCapnogram(input);
    const cuts = [0, 77, 1500, 2901, input.count];
    const parts = cuts.slice(1).map((end, index) => {
      const start = cuts.at(index) ?? 0;
      return sampleCapnogram({ ...input, t0Ms: start * STEP_MS, count: end - start });
    });

    expect(
      maxDifference(Float32Array.from(parts.flatMap((part) => Array.from(part))), whole),
    ).toBeLessThan(1e-4);
  });

  it.each(CASES)("gives the same samples for %s in any order of the queries", (_, input) => {
    const starts = [3000, 1000, 0, 2000];
    const queried = starts.map((start) =>
      sampleCapnogram({ ...input, t0Ms: start * STEP_MS, count: 1000 }),
    );
    const whole = sampleCapnogram(input);

    for (const [slot, start] of starts.entries()) {
      expect(
        maxDifference(queried.at(slot) ?? new Float32Array(0), whole.slice(start, start + 1000)),
      ).toBeLessThan(1e-4);
    }
  });

  it("does not depend on how late the window is", () => {
    const late = sampleCapnogram({ ...BASE, t0Ms: 3_600_000, count: 400 });
    const later = sampleCapnogram({ ...BASE, t0Ms: 3_600_000 + 200 * STEP_MS, count: 200 });

    expect(maxDifference(late.slice(200), later)).toBeLessThan(1e-4);
  });
});

describe("invalid input", () => {
  it("fills in the sample rate", () => {
    expect(parseCapnogramInput(BASE).sampleRateHz).toBe(20);
  });

  it("rejects values outside the ranges of the vitals", () => {
    expect(codeOf(() => capnogram({ rr: -1 }))).toBe("INVALID_SAMPLE_INPUT");
    expect(codeOf(() => capnogram({ rr: 61 }))).toBe("INVALID_SAMPLE_INPUT");
    expect(codeOf(() => capnogram({ etco2: -1 }))).toBe("INVALID_SAMPLE_INPUT");
    expect(codeOf(() => capnogram({ etco2: 101 }))).toBe("INVALID_SAMPLE_INPUT");
  });

  it("rejects a seed that is not an unsigned 32 bit integer", () => {
    expect(codeOf(() => capnogram({ seed: -1 }))).toBe("INVALID_SAMPLE_INPUT");
    expect(codeOf(() => capnogram({ seed: 1.5 }))).toBe("INVALID_SAMPLE_INPUT");
  });

  it("rejects a negative start, a bad count and a sample rate out of range", () => {
    expect(codeOf(() => capnogram({ startedAtMs: -1 }))).toBe("INVALID_SAMPLE_INPUT");
    expect(codeOf(() => capnogram({ count: -1 }))).toBe("INVALID_SAMPLE_INPUT");
    expect(codeOf(() => capnogram({ count: 2_000_000 }))).toBe("INVALID_SAMPLE_INPUT");
    expect(codeOf(() => capnogram({ sampleRateHz: 1 }))).toBe("INVALID_SAMPLE_INPUT");
  });

  it("rejects unknown fields and a compression rate out of range", () => {
    const extra = { ...BASE, lead: "II" };

    expect(codeOf(() => sampleCapnogram(extra))).toBe("INVALID_SAMPLE_INPUT");
    expect(codeOf(() => capnogram({ cpr: { rateCpm: 5, quality: 1 } }))).toBe(
      "INVALID_SAMPLE_INPUT",
    );
  });
});

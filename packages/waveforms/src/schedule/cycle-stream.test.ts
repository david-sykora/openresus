import { describe, expect, it } from "vitest";

import { atrialPeriodOfCycle, createAtrialWaveStream, createCycleStream } from "./cycle-stream.js";

describe("atrialPeriodOfCycle", () => {
  it("spreads a cycle with one dropped QRS over its P waves", () => {
    expect(atrialPeriodOfCycle(1000, 4)).toBe(750);
    expect(atrialPeriodOfCycle(1000, 3)).toBeCloseTo(666.667, 3);
    expect(atrialPeriodOfCycle(1000, 2)).toBe(500);
  });
});

describe("createCycleStream", () => {
  const stream = createCycleStream({
    startMs: 100,
    atrialPeriodMs: 500,
    pWavesPerCycle: 3,
    prMsAt: (position) => 150 + 50 * position,
    qrsMs: 100,
  });

  it("gives the conducted beats their PR by position and drops the last of a cycle", () => {
    expect(stream.eventAt(0)).toEqual({
      at: 250,
      kind: "sinus",
      qrsMs: 100,
      conducted: true,
      beatIndex: 0,
      pWaveAt: 100,
    });
    expect(stream.eventAt(1)).toEqual({
      at: 800,
      kind: "sinus",
      qrsMs: 100,
      conducted: true,
      beatIndex: 1,
      pWaveAt: 600,
    });
    expect(stream.eventAt(2)).toEqual({
      at: 1100,
      kind: "sinus",
      qrsMs: 0,
      conducted: false,
      beatIndex: 2,
      pWaveAt: 1100,
    });
  });

  it("repeats after one cycle", () => {
    expect(stream.eventAt(3)).toEqual({
      at: 1750,
      kind: "sinus",
      qrsMs: 100,
      conducted: true,
      beatIndex: 3,
      pWaveAt: 1600,
    });
    expect(stream.patternLength).toBe(3);
  });

  it("states the offsets of its events from the P wave grid", () => {
    expect(stream.minOffsetMs).toBe(0);
    expect(stream.maxOffsetMs).toBe(200);
  });
});

describe("createAtrialWaveStream", () => {
  it("gives P waves without a QRS at a regular distance", () => {
    const stream = createAtrialWaveStream(100, 750.4);

    expect(stream.eventAt(0)).toEqual({
      at: 100,
      kind: "sinus",
      qrsMs: 0,
      conducted: false,
      beatIndex: 0,
      pWaveAt: 100,
    });
    expect(stream.eventAt(2).at).toBe(1601);
    expect(stream.patternLength).toBe(1);
  });
});

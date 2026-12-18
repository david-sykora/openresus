import { describe, expect, it } from "vitest";

import { FIXTURE_SEED } from "./fixtures.test-support.js";
import { createGridStream, periodOfRate } from "./grid-stream.js";

import type { GridStreamOptions } from "./grid-stream.js";

function options(overrides: Partial<GridStreamOptions>): GridStreamOptions {
  return {
    startMs: 1000,
    seed: FIXTURE_SEED,
    periodMs: 500,
    noiseVariability: 0,
    respiratoryVariability: 0,
    kind: "atrial",
    qrsMs: 90,
    conducted: true,
    pWave: { placement: "none" },
    ...overrides,
  };
}

describe("periodOfRate", () => {
  it("converts beats per minute to milliseconds per beat", () => {
    expect(periodOfRate(60)).toBe(1000);
    expect(periodOfRate(300)).toBe(200);
    expect(periodOfRate(80)).toBe(750);
  });
});

describe("createGridStream", () => {
  it("places a beat without P wave on the grid", () => {
    const stream = createGridStream(options({}));

    expect(stream.eventAt(0)).toEqual({
      at: 1000,
      kind: "atrial",
      qrsMs: 90,
      conducted: true,
      beatIndex: 0,
    });
    expect(stream.eventAt(3)).toEqual({
      at: 2500,
      kind: "atrial",
      qrsMs: 90,
      conducted: true,
      beatIndex: 3,
    });
    expect(stream.patternLength).toBe(1);
  });

  it("places the P wave before the QRS by the PR interval", () => {
    const stream = createGridStream(options({ pWave: { placement: "before", prMs: 160 } }));

    expect(stream.eventAt(2)).toEqual({
      at: 2160,
      kind: "atrial",
      qrsMs: 90,
      conducted: true,
      beatIndex: 2,
      pWaveAt: 2000,
    });
    expect(stream.minOffsetMs).toBe(160);
    expect(stream.maxOffsetMs).toBe(160);
  });

  it("places a retrograde P wave right after the QRS", () => {
    const stream = createGridStream(options({ pWave: { placement: "after" }, conducted: false }));

    expect(stream.eventAt(1)).toEqual({
      at: 1500,
      kind: "atrial",
      qrsMs: 90,
      conducted: false,
      beatIndex: 1,
      pWaveAt: 1590,
    });
  });

  it("states how far an event may lie from its grid point", () => {
    const stream = createGridStream(options({ noiseVariability: 0.1, periodMs: 800 }));

    expect(stream.minOffsetMs).toBe(-299.5);
    expect(stream.maxOffsetMs).toBe(299.5);
  });

  it("rounds event times to whole milliseconds", () => {
    const stream = createGridStream(options({ periodMs: 333.3333 }));

    expect(Number.isInteger(stream.eventAt(7).at)).toBe(true);
  });
});

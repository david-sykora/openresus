import { describe, expect, it } from "vitest";

import { addPulse, pulseRun, pulseValue } from "./pulse-shape.js";
import {
  ECG_SAMPLE_RATE_HZ,
  createSampleGrid,
  endOfGrid,
  sampleRange,
  timeOfSample,
} from "./sample-grid.js";
import { createVectorBuffer } from "./vector-buffer.js";

const PULSE = { centreMs: 1000, riseMs: 10, fallMs: 30 };

describe("asymmetric Gaussian pulses", () => {
  it("has height 1 at the centre", () => {
    expect(pulseValue(PULSE, 1000)).toBe(1);
  });

  it("falls off faster before the peak than after it when the rise is shorter", () => {
    expect(pulseValue(PULSE, 990)).toBeCloseTo(Math.exp(-0.5), 12);
    expect(pulseValue(PULSE, 1030)).toBeCloseTo(Math.exp(-0.5), 12);
    expect(pulseValue(PULSE, 970)).toBeLessThan(pulseValue(PULSE, 1030));
  });

  it("adds a pulse of the given height to the samples it covers", () => {
    const grid = createSampleGrid(900, 200, ECG_SAMPLE_RATE_HZ);
    const out = createVectorBuffer(200);

    addPulse(out, grid, PULSE, { x: 0.5, y: 0, z: 0 });

    const peakIndex = Math.round((1000 - 900) / grid.stepMs);
    expect(out.x.at(peakIndex)).toBeCloseTo(0.5, 12);
    expect(out.x.at(-1)).toBeCloseTo(0.5 * pulseValue(PULSE, timeOfSample(grid, 199)), 12);
  });

  it("adds the same shape to all three components of the heart vector, scaled by its components", () => {
    const grid = createSampleGrid(900, 200, ECG_SAMPLE_RATE_HZ);
    const out = createVectorBuffer(200);

    addPulse(out, grid, PULSE, { x: 1, y: -2, z: 0 });

    const peakIndex = Math.round((1000 - 900) / grid.stepMs);
    expect(out.x.at(peakIndex)).toBeCloseTo(1, 12);
    expect(out.y.at(peakIndex)).toBeCloseTo(-2, 12);
    expect(out.z.every((value) => value === 0)).toBe(true);
  });

  it("accumulates pulses instead of replacing the samples", () => {
    const grid = createSampleGrid(900, 100, ECG_SAMPLE_RATE_HZ);
    const out = createVectorBuffer(100);

    addPulse(out, grid, PULSE, { x: 1, y: 0, z: 0 });
    addPulse(out, grid, PULSE, { x: 1, y: 0, z: 0 });

    expect(out.x[25]).toBeCloseTo(2, 12);
  });

  it("leaves the samples alone for a pulse of height 0 or one outside the window", () => {
    const grid = createSampleGrid(0, 50, ECG_SAMPLE_RATE_HZ);
    const out = createVectorBuffer(50);

    addPulse(out, grid, PULSE, { x: 0, y: 0, z: 0 });
    addPulse(out, grid, PULSE, { x: 1, y: 1, z: 1 });

    expect(out.x.every((value) => value === 0)).toBe(true);
    expect(out.y.every((value) => value === 0)).toBe(true);
    expect(out.z.every((value) => value === 0)).toBe(true);
  });

  it("gives the same values whatever window the pulse is drawn in", () => {
    const whole = createVectorBuffer(400);
    const wholeGrid = createSampleGrid(500, 400, ECG_SAMPLE_RATE_HZ);
    addPulse(whole, wholeGrid, PULSE, { x: 0.9, y: 0, z: 0 });

    const secondGrid = createSampleGrid(timeOfSample(wholeGrid, 150), 250, ECG_SAMPLE_RATE_HZ);
    const second = createVectorBuffer(250);
    addPulse(second, secondGrid, PULSE, { x: 0.9, y: 0, z: 0 });

    expect(Array.from(second.x)).toEqual(Array.from(whole.x.subarray(150)));
  });
});

describe("sample grid", () => {
  it("places samples 4 ms apart at 250 Hz", () => {
    const grid = createSampleGrid(10_000, 5, ECG_SAMPLE_RATE_HZ);

    expect(grid.stepMs).toBe(4);
    expect(timeOfSample(grid, 3)).toBe(10_012);
    expect(endOfGrid(grid)).toBe(10_020);
  });

  it("finds the samples in a time range, clipped to the window", () => {
    const grid = createSampleGrid(0, 100, ECG_SAMPLE_RATE_HZ);

    expect(sampleRange(grid, 10, 20)).toEqual({ first: 3, end: 6 });
    expect(sampleRange(grid, -50, 8)).toEqual({ first: 0, end: 3 });
    expect(sampleRange(grid, 390, 1000)).toEqual({ first: 98, end: 100 });
    expect(sampleRange(grid, 1000, 2000).end).toBeLessThanOrEqual(
      sampleRange(grid, 1000, 2000).first,
    );
  });
});

describe("the run of samples a pulse covers", () => {
  it("gives the values of the pulse at the samples within 5 standard deviations and the index of the first", () => {
    const grid = createSampleGrid(900, 200, ECG_SAMPLE_RATE_HZ);

    const run = pulseRun(grid, PULSE);

    const range = sampleRange(grid, 1000 - 5 * 10, 1000 + 5 * 30);
    expect(run.first).toBe(range.first);
    expect(run.shape).toHaveLength(range.end - range.first);
    expect(run.shape[Math.round((1000 - 900) / grid.stepMs) - run.first]).toBe(1);
  });

  it("gives an empty run for a pulse outside the window", () => {
    const grid = createSampleGrid(0, 50, ECG_SAMPLE_RATE_HZ);

    expect(pulseRun(grid, { centreMs: 5000, riseMs: 10, fallMs: 10 }).shape).toHaveLength(0);
  });
});

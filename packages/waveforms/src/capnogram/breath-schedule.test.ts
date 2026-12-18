import { describe, expect, it } from "vitest";

import { BREATH_JITTER_SHARE, createBreathSchedule } from "./breath-schedule.js";

import type { BreathCycle, BreathSchedule, BreathScheduleOptions } from "./breath-schedule.js";

const SEED = 20_261_011;
const RR = 16;
const INTERVAL_MS = 60_000 / RR;

function schedule(overrides: Partial<BreathScheduleOptions> = {}): BreathSchedule {
  return createBreathSchedule({ seed: SEED, startedAtMs: 0, rr: RR, ...overrides });
}

/** The first `count` breath onsets, found by walking the cycles. */
function onsets(count: number, overrides: Partial<BreathScheduleOptions> = {}): readonly number[] {
  const breaths = schedule(overrides);
  const found: number[] = [];
  let cycle: BreathCycle | undefined = breaths.cycleAt(overrides.startedAtMs ?? 0);
  while (cycle !== undefined && found.length < count) {
    found.push(cycle.startMs);
    cycle = breaths.cycleAt(cycle.endMs);
  }
  return found;
}

describe("breath schedule", () => {
  it("has no breath before the start", () => {
    expect(schedule({ startedAtMs: 5000 }).cycleAt(4999)).toBeUndefined();
    expect(schedule({ startedAtMs: 5000 }).cycleAt(-1)).toBeUndefined();
  });

  it("starts the first breath exactly at the start", () => {
    const first = schedule({ startedAtMs: 5000 }).cycleAt(5000);

    expect(first?.startMs).toBe(5000);
  });

  it("places the breath that a time lies in around that time", () => {
    const breaths = schedule();

    for (let timeMs = 0; timeMs < 120_000; timeMs += 733) {
      const cycle = breaths.cycleAt(timeMs);

      expect(cycle).toBeDefined();
      expect(cycle?.startMs ?? Infinity).toBeLessThanOrEqual(timeMs);
      expect(cycle?.endMs ?? 0).toBeGreaterThan(timeMs);
    }
  });

  it("chains the cycles: a cycle ends where the next one starts", () => {
    const breaths = schedule();
    const first = breaths.cycleAt(1000);
    const second = breaths.cycleAt(first?.endMs ?? 0);

    expect(second?.startMs).toBe(first?.endMs);
    expect(breaths.cycleAt((first?.endMs ?? 0) - 1)?.startMs).toBe(first?.startMs);
  });

  it("keeps every breath within the jitter of the grid of the respiratory rate", () => {
    const starts = onsets(300);

    expect(starts).toHaveLength(300);
    for (const [index, start] of starts.entries()) {
      expect(Math.abs(start - index * INTERVAL_MS)).toBeLessThanOrEqual(
        BREATH_JITTER_SHARE * INTERVAL_MS + 1e-6,
      );
    }
  });

  it("never lets two breaths come closer than 0.8 of the interval", () => {
    const starts = onsets(300);
    const gaps = starts.slice(1).map((start, index) => start - (starts.at(index) ?? 0));

    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0.8 * INTERVAL_MS - 1e-6);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(1.2 * INTERVAL_MS + 1e-6);
  });

  it("jitters the breaths: the gaps differ", () => {
    const starts = onsets(50);
    const gaps = starts.slice(1).map((start, index) => start - (starts.at(index) ?? 0));

    expect(new Set(gaps.map((gap) => Math.round(gap))).size).toBeGreaterThan(20);
  });

  it("keeps the average interval of the respiratory rate", () => {
    const starts = onsets(1000);

    expect(((starts.at(-1) ?? 0) - (starts.at(0) ?? 0)) / 999).toBeCloseTo(INTERVAL_MS, -1);
  });

  it("follows the respiratory rate", () => {
    const fast = onsets(100, { rr: 40 });

    expect(fast.at(-1) ?? 0).toBeLessThan(100 * (60_000 / 40) * 1.1);
    expect(fast.at(-1) ?? 0).toBeGreaterThan(99 * (60_000 / 40) * 0.9);
  });

  it("gives the same breaths for the same seed, in any order of the questions", () => {
    const forward = schedule();
    const backward = schedule();
    const times = [0, 5000, 90_000, 31_000, 300_000, 17_000];

    expect(times.map((timeMs) => forward.cycleAt(timeMs))).toEqual(
      [...times]
        .reverse()
        .map((timeMs) => backward.cycleAt(timeMs))
        .reverse(),
    );
  });

  it("gives other breaths for another seed", () => {
    expect(onsets(20, { seed: SEED + 1 })).not.toEqual(onsets(20));
    expect(onsets(20, { seed: SEED + 1 }).at(0)).toBe(onsets(20).at(0));
  });

  it("moves the whole schedule with the start", () => {
    const early = onsets(10);
    const late = onsets(10, { startedAtMs: 7000 });

    for (const [index, start] of late.entries()) {
      expect(start).toBeCloseTo((early.at(index) ?? 0) + 7000, 6);
    }
  });
});

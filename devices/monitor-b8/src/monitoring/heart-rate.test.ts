import { describe, expect, it } from "vitest";

import { HR_INTERVALS, heartRateOf, withBeat } from "./heart-rate.js";

/** Beats with the given intervals in ms, starting at 0. */
function beatsOf(intervals: readonly number[]): readonly number[] {
  return intervals.reduce<readonly number[]>(
    (beats, interval) => [...beats, (beats.at(-1) ?? 0) + interval],
    [0],
  );
}

describe("MonitorB8 heart rate from the QRS events", () => {
  it("B8-ECG-021 the rate is 60000 divided by the mean of the R-R intervals in ms, rounded", () => {
    expect(heartRateOf(beatsOf([1000, 1000, 1000]))).toBe(60);
    expect(heartRateOf(beatsOf([500]))).toBe(120);
    expect(heartRateOf(beatsOf([800, 700]))).toBe(80);
    expect(heartRateOf(beatsOf([1000, 1005]))).toBe(60);
    expect(heartRateOf(beatsOf([666]))).toBe(90);
  });

  it("B8-ECG-021 without an interval there is no rate", () => {
    expect(heartRateOf([])).toBeUndefined();
    expect(heartRateOf([1000])).toBeUndefined();
  });

  it("B8-ECG-021 the mean is taken over the last up to 8 intervals: the 9th and older intervals do not count", () => {
    expect(HR_INTERVALS).toBe(8);
    const oldInterval = 3000;
    const intervals = [oldInterval, ...Array.from({ length: 8 }, () => 500)];
    const times = beatsOf(intervals).reduce<readonly number[]>(
      (kept, at) => withBeat(kept, at),
      [],
    );
    expect(times).toHaveLength(9);
    expect(heartRateOf(times)).toBe(120);
  });

  it("B8-ECG-021 with 7 intervals all 7 are averaged", () => {
    const times = beatsOf([1000, 1000, 1000, 1000, 1000, 1000, 400]).reduce<readonly number[]>(
      (kept, at) => withBeat(kept, at),
      [],
    );
    expect(heartRateOf(times)).toBe(Math.round(60_000 / (6400 / 7)));
  });

  it("B8-ECG-021 a rate above 300 is returned as it is: the window shows --- outside 0 to 300 (B8-SCR-117)", () => {
    expect(heartRateOf(beatsOf([150]))).toBe(400);
  });

  it("B8-ECG-021 an interval of 0 or less is not an interval", () => {
    expect(heartRateOf([1000, 1000])).toBeUndefined();
  });
});

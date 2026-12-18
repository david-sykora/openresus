import { describe, expect, it } from "vitest";

import { BEATS_KEPT, HR_NO_QRS_MS, displayedRateOf, heartRateOf, withBeat } from "./heart-rate.js";

/** The beat times of a series of R-R intervals starting at 0. */
function beatsOf(intervals: readonly number[]): readonly number[] {
  return intervals.reduce<number[]>(
    (times, interval) => [...times, (times.at(-1) ?? 0) + interval],
    [0],
  );
}

describe("MonitorD3 heart rate averaging", () => {
  it("D3-ECG-041 one beat has no interval and gives no rate", () => {
    expect(heartRateOf([])).toBeUndefined();
    expect(heartRateOf([5000])).toBeUndefined();
  });

  it("D3-ECG-041 with fewer than 3 intervals the ones available are used and nothing is dropped", () => {
    expect(heartRateOf(beatsOf([1000]))).toBe(60);
    expect(heartRateOf(beatsOf([1000, 500]))).toBe(80);
  });

  it("D3-ECG-041 from 3 intervals on the longest and the shortest are dropped: 400, 500, 900 average to 500", () => {
    expect(heartRateOf(beatsOf([400, 500, 900]))).toBe(120);
  });

  it("D3-ECG-041 12 intervals drop the longest and the shortest of the twelve; 4 and 3 intervals follow the same rule", () => {
    const twelve = [600, 600, 600, 600, 600, 600, 600, 600, 600, 600, 300, 1100];
    expect(heartRateOf(beatsOf(twelve))).toBe(100);
    expect(heartRateOf(beatsOf([600, 600, 300, 1100]))).toBe(100);
  });

  it("D3-ECG-041 only the last twelve intervals count: an older one is ignored", () => {
    const beats = beatsOf([2000, ...Array.from({ length: 12 }, () => 500)]);
    expect(beats).toHaveLength(BEATS_KEPT + 1);
    expect(heartRateOf(beats)).toBe(120);
    expect(withBeat(beats.slice(0, BEATS_KEPT), 99_000)).toHaveLength(BEATS_KEPT);
  });

  it("D3-ECG-041 the last three intervals each above 1200 ms use 60 000 over the mean of the last four: 1199 ms is the other rule", () => {
    const slow = beatsOf([800, 1201, 1201, 1201]);
    expect(heartRateOf(slow)).toBe(Math.round(60_000 / ((800 + 1201 * 3) / 4)));
    const edge = beatsOf([800, 1200, 1201, 1201]);
    expect(heartRateOf(edge)).toBe(Math.round(60_000 / ((1200 + 1201) / 2)));
    const below = beatsOf([800, 1199, 1201, 1201]);
    expect(heartRateOf(below)).toBe(Math.round(60_000 / ((1199 + 1201) / 2)));
  });

  it("D3-ECG-041 1201 ms in all three of the last intervals: 3 intervals give the mean of those 3", () => {
    expect(heartRateOf(beatsOf([1201, 1201, 1201]))).toBe(50);
  });

  it("D3-ECG-041 the rate is rounded", () => {
    expect(heartRateOf(beatsOf([700, 700, 700]))).toBe(86);
    expect(heartRateOf(beatsOf([699, 699, 699]))).toBe(86);
  });

  it("D3-ECG-043 the HR shows no value after 4 s without a QRS: the constant is 4000 ms", () => {
    expect(HR_NO_QRS_MS).toBe(4000);
  });
});

describe("MonitorD3 heart rate display range", () => {
  it.each([
    [14, undefined],
    [15, 15],
    [300, 300],
    [301, undefined],
  ])("D3-ECG-042 Adu shows %i as %s", (bpm, shown) => {
    expect(displayedRateOf(bpm, false)).toBe(shown);
  });

  it.each([
    [14, undefined],
    [15, 15],
    [350, 350],
    [351, undefined],
  ])("D3-ECG-042 Ped shows %i as %s", (bpm, shown) => {
    expect(displayedRateOf(bpm, true)).toBe(shown);
  });

  it("D3-ECG-042 no rate stays no value", () => {
    expect(displayedRateOf(undefined, false)).toBeUndefined();
  });
});

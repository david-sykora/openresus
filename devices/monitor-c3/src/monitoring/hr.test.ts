import { describe, expect, it } from "vitest";

import {
  HR_FIRST_MS,
  HR_NO_BEAT_MS,
  HR_RANGE_PER_MIN,
  heartRateOf,
  withBeat,
} from "./heart-rate.js";

/** QRS times with a constant interval. */
function beatsEvery(intervalMs: number, count: number, startMs = 0): readonly number[] {
  return Array.from({ length: count }, (_, index) => startMs + index * intervalMs);
}

describe("the heart rate", () => {
  it("C3-ECG-017 averages the R-R intervals of a steady rhythm: 60 per minute for one beat a second", () => {
    expect(heartRateOf(beatsEvery(1000, 9))).toBe(60);
    expect(heartRateOf(beatsEvery(500, 9))).toBe(120);
  });

  it("C3-ECG-017 keeps the last 9 beats", () => {
    const many = beatsEvery(1000, 20).reduce<readonly number[]>(withBeat, []);
    expect(many).toHaveLength(9);
    expect(many.at(0)).toBe(11_000);
    expect(many.at(-1)).toBe(19_000);
  });

  it("C3-ECG-017 drops the longest and the shortest of 8 intervals and averages the other 6", () => {
    // Intervals 1000 x 6, one of 400 (shortest) and one of 3000 (longest): the mean of the six is 1000 ms.
    const intervals = [1000, 1000, 400, 1000, 1000, 3000, 1000, 1000];
    const beats = intervals.reduce<readonly number[]>(
      (list, interval) => [...list, (list.at(-1) ?? 0) + interval],
      [0],
    );
    expect(beats).toHaveLength(9);
    expect(heartRateOf(beats)).toBe(60);
  });

  it("C3-ECG-017 OQ-593 averages all intervals while fewer than 8 exist, and gives no value for a single beat", () => {
    expect(heartRateOf([0])).toBeUndefined();
    expect(heartRateOf([])).toBeUndefined();
    expect(heartRateOf([0, 1000])).toBe(60);
    expect(heartRateOf([0, 1000, 3000])).toBe(40);
  });

  it("C3-ECG-017 shows the bars outside 18 to 300 per minute", () => {
    expect(HR_RANGE_PER_MIN).toEqual({ min: 18, max: 300 });
    expect(heartRateOf(beatsEvery(3333, 3))).toBe(18);
    expect(heartRateOf(beatsEvery(3500, 3))).toBeUndefined();
    expect(heartRateOf(beatsEvery(200, 9))).toBe(300);
    expect(heartRateOf(beatsEvery(190, 9))).toBeUndefined();
  });

  it("C3-ECG-017 C3-ECG-018 waits 5 s for the first value and 3.3 s for the next beat", () => {
    expect(HR_FIRST_MS).toBe(5000);
    expect(HR_NO_BEAT_MS).toBe(3300);
    expect(1 / (HR_NO_BEAT_MS / 60_000)).toBeLessThan(HR_RANGE_PER_MIN.min + 1);
  });

  it("C3-ECG-017 ignores beats that do not move on in time", () => {
    expect(heartRateOf([1000, 1000, 2000])).toBe(60);
  });

  it("C3-ECG-017 OQ-719 follows a rise from 60 to 120 per minute within 5 s", () => {
    const steady = beatsEvery(1000, 9);
    const rising = beatsEvery(500, 10, 8000).reduce(withBeat, steady);
    expect(heartRateOf(rising)).toBe(120);
  });

  it("C3-ECG-017 OQ-719 pins the slower fall of the trimmed mean: 120 to 60 per minute shows 80 after 4 s and 60 after 7 s", () => {
    const steady = beatsEvery(500, 9);
    const after = (seconds: number): number | undefined =>
      heartRateOf(beatsEvery(1000, seconds, 4000 + 1000).reduce(withBeat, steady));
    expect(after(4)).toBe(80);
    expect(after(7)).toBe(60);
  });
});

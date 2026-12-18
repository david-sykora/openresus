import { describe, expect, it } from "vitest";

import { qrsOnsetsOf } from "../ecg/qrs-onsets.js";
import { createRhythmModel } from "../ecg/rhythm-model.js";
import { asystole, pea, rhythmNamed, sinus } from "./pulse-fixtures.test-support.js";
import { leadInOnsets } from "./pulse-lead-in.js";

import type { TimeWindow } from "../ecg/pacing.js";

const START_MS = 20_000;

function lead(window: TimeWindow, rhythm = sinus(START_MS)): readonly number[] {
  return leadInOnsets(createRhythmModel(rhythm), window);
}

function firstOnsets(rhythm = sinus(START_MS)): readonly number[] {
  return qrsOnsetsOf(createRhythmModel(rhythm), START_MS, START_MS + 10_000);
}

describe("beats before a perfusing rhythm", () => {
  it("places beats before the first beat at the interval of the first two beats", () => {
    const [first = 0, second = 0] = firstOnsets();
    const interval = second - first;
    const onsets = lead({ fromMs: 0, toMs: START_MS });

    expect(interval).toBeGreaterThan(0);
    expect(onsets.length).toBeGreaterThan(20);
    expect(onsets.at(-1)).toBeCloseTo(first - interval, 6);
    for (const [index, onset] of onsets.entries()) {
      expect(onset).toBeCloseTo(first - (onsets.length - index) * interval, 6);
    }
  });

  it("gives only the beats inside the window, in ascending order", () => {
    const onsets = lead({ fromMs: 15_000, toMs: 18_000 });

    expect(onsets.length).toBeGreaterThan(2);
    expect(onsets.every((onset) => onset >= 15_000 && onset < 18_000)).toBe(true);
    expect(onsets).toEqual([...onsets].sort((a, b) => a - b));
  });

  it("gives the same beats to windows that overlap", () => {
    const whole = lead({ fromMs: 10_000, toMs: 30_000 });
    const part = lead({ fromMs: 14_000, toMs: 19_000 });

    expect(part).toEqual(whole.filter((onset) => onset >= 14_000 && onset < 19_000));
  });

  it("gives none to a window that starts at or after the first beat", () => {
    const [first = 0] = firstOnsets();

    expect(lead({ fromMs: first, toMs: first + 5000 })).toEqual([]);
    expect(lead({ fromMs: START_MS + 10_000, toMs: START_MS + 20_000 })).toEqual([]);
  });

  it("gives none to a window of no length", () => {
    expect(lead({ fromMs: 10_000, toMs: 10_000 })).toEqual([]);
  });

  it("reaches back as far as the window does, whatever the time", () => {
    const onsets = lead({ fromMs: -50_000, toMs: -40_000 });

    expect(onsets.length).toBeGreaterThan(10);
    expect(onsets.every((onset) => onset < -40_000)).toBe(true);
  });

  it.each([
    ["pulseless electrical activity", pea(START_MS)],
    ["asystole", asystole(START_MS)],
    ["ventricular fibrillation", rhythmNamed("vf", "nonPerfusing", 20_261_011, START_MS)],
  ])("gives none for %s", (_, rhythm) => {
    expect(lead({ fromMs: 0, toMs: START_MS }, rhythm)).toEqual([]);
  });

  it("gives none for a rhythm that beats less than every 5 s (no second beat close to the first)", () => {
    const slow = { ...sinus(START_MS), rateBpm: 10 };

    expect(lead({ fromMs: 0, toMs: START_MS }, slow)).toEqual([]);
  });

  it("takes the interval of the first two beats of an irregular rhythm", () => {
    const rhythm = rhythmNamed("atrial fibrillation", "perfusing", 20_261_011, START_MS);
    const [first = 0, second = 0] = firstOnsets(rhythm);
    const onsets = lead({ fromMs: 0, toMs: START_MS }, rhythm);

    expect(onsets.at(-1)).toBeCloseTo(first - (second - first), 6);
  });
});

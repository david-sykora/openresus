import { describe, expect, it } from "vitest";

import {
  LONE_PULSE_INTERVAL_MS,
  MAX_PULSE_INTERVAL_MS,
  RESTART_RAMP_MS,
  RUNOFF_MS,
  beatStateAt,
  beatsFromOnsets,
} from "./pulse-beats.js";
import { PLETH_PROFILE } from "./pulse-profiles.js";

describe("beats of a pulse train", () => {
  it("gives every beat the interval to the next one and links neighbours", () => {
    const beats = beatsFromOnsets([1000, 1800, 2700]);

    expect(beats.map((beat) => beat.intervalMs)).toEqual([800, 900, 900]);
    expect(beats.map((beat) => beat.hasPrevious)).toEqual([false, true, true]);
    expect(beats.map((beat) => beat.hasNext)).toEqual([true, true, false]);
  });

  it("treats a gap longer than the longest beat as a pause between two trains", () => {
    const beats = beatsFromOnsets([0, MAX_PULSE_INTERVAL_MS, 2 * MAX_PULSE_INTERVAL_MS + 1]);

    expect(beats.map((beat) => beat.hasNext)).toEqual([true, false, false]);
    expect(beats.map((beat) => beat.hasPrevious)).toEqual([false, true, false]);
    expect(beats.at(1)?.intervalMs).toBe(MAX_PULSE_INTERVAL_MS);
    expect(beats.at(2)?.intervalMs).toBe(LONE_PULSE_INTERVAL_MS);
  });

  it("gives a beat without neighbours the length of a lone pulse and the last beat of a train the length of the beat before it", () => {
    expect(beatsFromOnsets([3000]).map((beat) => beat.intervalMs)).toEqual([
      LONE_PULSE_INTERVAL_MS,
    ]);
    expect(beatsFromOnsets([0, 600, 1200]).at(2)?.intervalMs).toBe(600);
  });

  it("has no beats without onsets", () => {
    expect(beatsFromOnsets([])).toEqual([]);
    expect(beatStateAt([], PLETH_PROFILE, 100).active).toBe(false);
  });
});

describe("state of a pulse train", () => {
  const beats = beatsFromOnsets([1000, 1800, 2600]);

  it("is inactive before the first beat and active from its onset", () => {
    expect(beatStateAt(beats, PLETH_PROFILE, 999).active).toBe(false);
    expect(beatStateAt(beats, PLETH_PROFILE, 1000)).toMatchObject({ active: true, fraction: 0 });
  });

  it("follows the shape of the beat that started last", () => {
    const state = beatStateAt(beats, PLETH_PROFILE, 1800 + 120);

    expect(state.intervalMs).toBe(800);
    expect(state.fraction).toBeCloseTo(1, 2);
    expect(state.level).toBe(1);
  });

  it("lets the first beat after a pause grow from the level without flow within the restart ramp", () => {
    expect(beatStateAt(beats, PLETH_PROFILE, 1000).level).toBe(0);
    expect(beatStateAt(beats, PLETH_PROFILE, 1000 + RESTART_RAMP_MS / 2).level).toBeCloseTo(0.5, 6);
    expect(beatStateAt(beats, PLETH_PROFILE, 1000 + RESTART_RAMP_MS).level).toBe(1);
    expect(beatStateAt(beats, PLETH_PROFILE, 1700).level).toBe(1);
  });

  it("runs the level of the last beat off to 0 and then stops", () => {
    const afterShape = 2600 + 800;

    expect(beatStateAt(beats, PLETH_PROFILE, afterShape).level).toBe(1);
    expect(beatStateAt(beats, PLETH_PROFILE, afterShape + RUNOFF_MS / 2).level).toBeCloseTo(0.5, 2);
    expect(beatStateAt(beats, PLETH_PROFILE, afterShape + RUNOFF_MS - 1).level).toBeLessThan(0.001);
    expect(beatStateAt(beats, PLETH_PROFILE, afterShape + RUNOFF_MS).active).toBe(false);
    expect(beatStateAt(beats, PLETH_PROFILE, afterShape + RUNOFF_MS).fraction).toBe(0);
  });
});

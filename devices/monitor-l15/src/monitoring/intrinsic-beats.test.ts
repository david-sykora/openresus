import { describe, expect, it } from "vitest";

import { createBeatSchedule } from "@openresus/waveforms";

import { onsetsOf, sinusAt } from "../machine/pacer-rig.test-support.js";
import { ASYSTOLE_RHYTHM } from "../screen/patient.test-support.js";
import { intrinsicBeatsOf } from "./intrinsic-beats.js";

describe("L15-ECG-007 the intrinsic beats the sensing reads", () => {
  it("L15-ECG-007 gives the onset and the duration of every beat that has a QRS", () => {
    const rhythm = sinusAt(100);
    const beats = intrinsicBeatsOf(rhythm)(0, 3000);
    expect(beats).toEqual([
      { atMs: 160, qrsMs: 90 },
      { atMs: 760, qrsMs: 90 },
      { atMs: 1360, qrsMs: 90 },
      { atMs: 1960, qrsMs: 90 },
      { atMs: 2560, qrsMs: 90 },
    ]);
    expect(beats.map((beat) => beat.atMs)).toEqual(onsetsOf(rhythm, 0, 3000));
  });

  it("L15-ECG-007 leaves out the events of the schedule that have no QRS", () => {
    const rhythm = sinusAt(100);
    const all = createBeatSchedule(rhythm).beatsBetween(0, 3000);
    expect(intrinsicBeatsOf(rhythm)(0, 3000)).toHaveLength(
      all.filter((beat) => beat.qrsMs > 0).length,
    );
  });

  it("L15-ECG-007 gives no beats for a rhythm without beats", () => {
    expect(intrinsicBeatsOf(ASYSTOLE_RHYTHM)(0, 10_000)).toEqual([]);
  });

  it("L15-ECG-007 gives no beats for a rhythm that cannot be scheduled instead of throwing", () => {
    const broken = { ...sinusAt(100), rateBpm: null };
    expect(intrinsicBeatsOf(broken)(0, 10_000)).toEqual([]);
  });
});

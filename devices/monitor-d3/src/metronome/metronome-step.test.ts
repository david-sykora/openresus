import { describe, expect, it } from "vitest";

import { patternOf } from "./metronome-pattern.js";
import {
  IDLE_METRONOME,
  MAX_BEATS_PER_ADVANCE,
  advanceMetronome,
  metronomeDeadline,
  startMetronome,
  stopMetronome,
} from "./metronome-step.js";

import type { MetronomeEffect, MetronomeStartInput, MetronomeState } from "./metronome-step.js";

const START: MetronomeStartInput = {
  enabled: true,
  prompts: true,
  pattern: patternOf("30:2"),
  patient: "adult",
};

/** The times of the beats and of the ventilation prompts. */
interface Timeline {
  readonly beats: number[];
  readonly ventilate: number[];
}

/** Runs the metronome from a start at 0 ms and returns the times of every beat and ventilation prompt up to `untilMs`. */
function timeline(input: MetronomeStartInput, untilMs: number): Timeline {
  const beats: number[] = [];
  const ventilate: number[] = [];
  const first = startMetronome(IDLE_METRONOME, input, 0);
  let state: MetronomeState = first.state;
  first.effects.forEach((effect) => {
    if (effect.kind === "beat") {
      beats.push(0);
    }
  });
  for (let at = 1; at <= untilMs; at += 1) {
    const due = metronomeDeadline(state);
    if (due !== undefined && due <= at) {
      const step = advanceMetronome(state, due);
      state = step.state;
      step.effects.forEach((effect: MetronomeEffect) => {
        if (effect.kind === "beat") {
          beats.push(due);
        }
        if (effect.kind === "ventilate") {
          ventilate.push(due);
        }
      });
    }
  }
  return { beats, ventilate };
}

describe("MonitorD3 metronome steps", () => {
  it("D3-CPR-001 D3-SET-457 a start request does nothing with cpr.metronome off, with the voice prompts off or while it runs", () => {
    for (const input of [
      { ...START, enabled: false },
      { ...START, prompts: false },
    ]) {
      const step = startMetronome(IDLE_METRONOME, input, 0);
      expect(step).toEqual({ state: IDLE_METRONOME, effects: [] });
    }
    const running = startMetronome(IDLE_METRONOME, START, 0).state;
    expect(startMetronome(running, START, 100)).toEqual({ state: running, effects: [] });
  });

  it("D3-CPR-003 D3-CPR-008 a start plays the first beat at once and reports cprMetronome on with the ratio and the patient", () => {
    const step = startMetronome(IDLE_METRONOME, START, 1000);
    expect(step.effects).toEqual([
      { kind: "report", on: true, pattern: START.pattern, patient: "adult", atMs: 1000 },
      { kind: "beat" },
    ]);
    expect(metronomeDeadline(step.state)).toBe(1545);
  });

  it("D3-CPR-003 D3-CPR-004 with 30:2 there are 30 beats every 545 ms, then the next beat comes 8.6 s after the 30th, and the cycle repeats", () => {
    const { beats, ventilate } = timeline(START, 45_000);
    const first30 = Array.from({ length: 30 }, (_unused, index) => index * 545);
    expect(beats.slice(0, 30)).toEqual(first30);
    const thirtieth = 29 * 545;
    expect(beats[30]).toBe(thirtieth + 8600);
    expect(beats[31]).toBe(thirtieth + 8600 + 545);
    expect(ventilate[0]).toBe(thirtieth);
    expect(ventilate[1]).toBe(thirtieth + 8600 + 29 * 545);
  });

  it("D3-CPR-004 D3-SET-459 OQ-2306 with 15:2 there are 15 beats and the shorter pause: the next beat 4.545 s after the 15th", () => {
    const { beats, ventilate } = timeline(
      { ...START, pattern: patternOf("15:2"), patient: "child" },
      20_000,
    );
    const fifteenth = 14 * 545;
    expect(beats[14]).toBe(fifteenth);
    expect(beats[15]).toBe(fifteenth + 4545);
    expect(beats[16]).toBe(fifteenth + 4545 + 545);
    expect(ventilate[0]).toBe(fifteenth);
    expect(ventilate[1]).toBe(fifteenth + 4545 + 14 * 545);
  });

  it("D3-CPR-005 the ventilation prompt is queued at the start of the pause, once per pause", () => {
    expect(timeline(START, 45_000).ventilate).toHaveLength(2);
  });

  it("D3-CPR-006 D3-SET-458 Compression only beats every 545 ms without pauses or ventilation prompts", () => {
    const { beats, ventilate } = timeline(
      { ...START, pattern: patternOf("compressionOnly") },
      60_000,
    );
    beats.slice(1).forEach((beat, index) => {
      expect(beat - (beats.at(index) ?? 0)).toBe(545);
    });
    expect(ventilate).toEqual([]);
    expect(beats.length).toBeGreaterThan(100);
  });

  it("D3-CPR-009 the stop stops the beats at once, drops a queued ventilation prompt and reports cprMetronome off", () => {
    const running = startMetronome(IDLE_METRONOME, START, 0).state;
    const step = stopMetronome(running, 2500);
    expect(step.state).toBe(IDLE_METRONOME);
    expect(step.effects).toEqual([
      { kind: "dropVentilate" },
      { kind: "report", on: false, pattern: undefined, patient: undefined, atMs: 2500 },
    ]);
    expect(metronomeDeadline(step.state)).toBeUndefined();
    expect(advanceMetronome(step.state, 10_000).effects).toEqual([]);
  });

  it("D3-CPR-009 a stop without a running metronome does nothing", () => {
    expect(stopMetronome(IDLE_METRONOME, 0)).toEqual({ state: IDLE_METRONOME, effects: [] });
  });

  it("D3-CPR-010 the pattern is fixed at the start: the running state carries its own pattern", () => {
    const running = startMetronome(IDLE_METRONOME, START, 0).state;
    expect(running.running ? running.pattern : undefined).toEqual(START.pattern);
  });

  it("D3-CPR-003 the progress guard: a clock that jumps far ahead plays a bounded number of beats and moves the next beat past now", () => {
    const running = startMetronome(
      IDLE_METRONOME,
      { ...START, pattern: patternOf("compressionOnly") },
      0,
    ).state;
    const step = advanceMetronome(running, 1_000_000);
    expect(step.effects).toHaveLength(MAX_BEATS_PER_ADVANCE);
    expect(metronomeDeadline(step.state)).toBe(1_000_545);
  });
});

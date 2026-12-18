import { describe, expect, it } from "vitest";

import { AlarmError } from "./alarm-error.js";
import {
  NO_AUDIO_PAUSE,
  cancelAudioPause,
  isAudioPaused,
  remainingMs,
  remainingWholeSeconds,
  startAudioPause,
} from "./audio-pause.js";

const TWO_MINUTES = 120_000;

describe("audio pause", () => {
  it("a started pause records its kind, start, duration and breakthrough flag", () => {
    expect(startAudioPause("first", 5000, TWO_MINUTES, true)).toEqual({
      status: "running",
      kind: "first",
      startedAtMs: 5000,
      durationMs: TWO_MINUTES,
      allowsBreakthrough: true,
    });
  });

  it("a pause is running from its start up to, not including, its end", () => {
    const pause = startAudioPause("first", 1000, TWO_MINUTES, true);
    expect(isAudioPaused(pause, 1000)).toBe(true);
    expect(isAudioPaused(pause, 1000 + TWO_MINUTES - 1)).toBe(true);
    expect(isAudioPaused(pause, 1000 + TWO_MINUTES)).toBe(false);
    expect(isAudioPaused(pause, 1000 + TWO_MINUTES + 1)).toBe(false);
  });

  it("no pause is never paused and has no time left", () => {
    expect(isAudioPaused(NO_AUDIO_PAUSE, 0)).toBe(false);
    expect(remainingMs(NO_AUDIO_PAUSE, 0)).toBe(0);
    expect(remainingWholeSeconds(NO_AUDIO_PAUSE, 0)).toBe(0);
  });

  it("a cancelled pause is no pause", () => {
    expect(cancelAudioPause()).toEqual(NO_AUDIO_PAUSE);
  });

  it("the remaining time never falls below 0 and never exceeds the duration", () => {
    const pause = startAudioPause("first", 1000, TWO_MINUTES, false);
    expect(remainingMs(pause, 1000)).toBe(TWO_MINUTES);
    expect(remainingMs(pause, 61_000)).toBe(60_000);
    expect(remainingMs(pause, 1000 + TWO_MINUTES)).toBe(0);
    expect(remainingMs(pause, 1000 + TWO_MINUTES + 5000)).toBe(0);
    expect(remainingMs(pause, 0)).toBe(TWO_MINUTES);
  });

  it("the remaining whole seconds are rounded up: 120 at the start, 118 two seconds later, 0 at the end", () => {
    const pause = startAudioPause("first", 0, TWO_MINUTES, false);
    expect(remainingWholeSeconds(pause, 0)).toBe(120);
    expect(remainingWholeSeconds(pause, 1)).toBe(120);
    expect(remainingWholeSeconds(pause, 1000)).toBe(119);
    expect(remainingWholeSeconds(pause, 2000)).toBe(118);
    expect(remainingWholeSeconds(pause, 2001)).toBe(118);
    expect(remainingWholeSeconds(pause, TWO_MINUTES - 1)).toBe(1);
    expect(remainingWholeSeconds(pause, TWO_MINUTES)).toBe(0);
  });

  it("a duration of 0 ms or less throws an AlarmError", () => {
    expect(() => startAudioPause("first", 0, 0, false)).toThrow(AlarmError);
    expect(() => startAudioPause("first", 0, -1, false)).toThrow(AlarmError);
    expect(() => startAudioPause("first", 0, Number.NaN, false)).toThrow(AlarmError);
    expect(() => startAudioPause("first", 0, 1, false)).not.toThrow();
    try {
      startAudioPause("first", 0, 0, false);
    } catch (error) {
      // The test inspects the machine-readable code of the error.
      expect(error).toMatchObject({ code: "INVALID_PAUSE" });
    }
  });
});

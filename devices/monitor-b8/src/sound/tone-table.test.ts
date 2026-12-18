import { describe, expect, it } from "vitest";

import {
  createRecordingAudioService,
  createFakeClock,
  toneTotalDurationMs,
  tonePassDurationMs,
} from "@openresus/device-sdk";

import { entryOf } from "../lookup.js";
import { TONES, TONE_IDS } from "./tone-table.js";

describe("MonitorB8 tone table", () => {
  it("B8-SND-001 has the ten tones of 12-messages-and-sounds, each under its own id", () => {
    expect([...TONE_IDS]).toEqual([
      "tone-alarm-high",
      "tone-alarm-medium",
      "tone-alarm-low",
      "tone-alarm-reminder",
      "tone-beat",
      "tone-pulse",
      "tone-nibp-done",
      "tone-startup",
      "tone-power-fail",
      "tone-touch",
    ]);
    for (const id of TONE_IDS) {
      expect(entryOf(TONES, id).id).toBe(id);
    }
  });

  it("B8-SND-001 B8-SND-003 tone-alarm-high: square, three 110 ms pulses of 510 Hz 90 ms apart, 490 ms silence, one pass of 1000 ms, continuous", () => {
    const tone = TONES["tone-alarm-high"];
    expect(tone.waveform).toBe("square");
    expect(tone.segments).toEqual([
      { type: "tone", startHz: 510, endHz: 510, durationMs: 110 },
      { type: "silence", durationMs: 90 },
      { type: "tone", startHz: 510, endHz: 510, durationMs: 110 },
      { type: "silence", durationMs: 90 },
      { type: "tone", startHz: 510, endHz: 510, durationMs: 110 },
      { type: "silence", durationMs: 490 },
    ]);
    expect(tone.partials).toBeUndefined();
    expect(tone.gain).toBeUndefined();
    expect(tone.repeat).toBe("continuous");
    expect(tonePassDurationMs(tone)).toBe(1000);
  });

  it("B8-SND-001 tone-alarm-medium: square, 440 Hz with the partial 397 Hz at gain 0.63, two 110 ms pulses 90 ms apart, 2390 ms silence, one pass of 2700 ms, continuous", () => {
    const tone = TONES["tone-alarm-medium"];
    expect(tone.waveform).toBe("square");
    expect(tone.segments).toEqual([
      { type: "tone", startHz: 440, endHz: 440, durationMs: 110 },
      { type: "silence", durationMs: 90 },
      { type: "tone", startHz: 440, endHz: 440, durationMs: 110 },
      { type: "silence", durationMs: 2390 },
    ]);
    expect(tone.partials).toEqual([{ frequencyHz: 397, gain: 0.63 }]);
    expect(tone.repeat).toBe("continuous");
    expect(tonePassDurationMs(tone)).toBe(2700);
  });

  it("B8-SND-001 tone-alarm-low: square, one 500 ms pulse of 397 Hz, one pass", () => {
    const tone = TONES["tone-alarm-low"];
    expect(tone.waveform).toBe("square");
    expect(tone.segments).toEqual([{ type: "tone", startHz: 397, endHz: 397, durationMs: 500 }]);
    expect(tone.repeat).toBe(1);
  });

  it("B8-SND-001 tone-alarm-reminder: the working default, square, one 110 ms pulse of 510 Hz, one pass", () => {
    const tone = TONES["tone-alarm-reminder"];
    expect(tone.waveform).toBe("square");
    expect(tone.segments).toEqual([{ type: "tone", startHz: 510, endHz: 510, durationMs: 110 }]);
    expect(tone.repeat).toBe(1);
  });

  it("B8-SND-001 tone-beat and tone-pulse: the working defaults, sine, one 50 ms burst, one pass (the pulse base is 1000 Hz at 100 % SpO2)", () => {
    for (const id of ["tone-beat", "tone-pulse"] as const) {
      const tone = entryOf(TONES, id);
      expect(tone.waveform, id).toBe("sine");
      expect(tone.segments, id).toEqual([
        { type: "tone", startHz: 1000, endHz: 1000, durationMs: 50 },
      ]);
      expect(tone.repeat, id).toBe(1);
    }
  });

  it("B8-SND-001 tone-nibp-done: sine, 523 Hz with the partials 1046, 1569, 2092 and 2615 Hz at gains 3.16, 2.0, 1.78 and 1.26, overall gain 0.11, 190 ms, one pass", () => {
    const tone = TONES["tone-nibp-done"];
    expect(tone.waveform).toBe("sine");
    expect(tone.segments).toEqual([{ type: "tone", startHz: 523, endHz: 523, durationMs: 190 }]);
    expect(tone.partials).toEqual([
      { frequencyHz: 1046, gain: 3.16 },
      { frequencyHz: 1569, gain: 2 },
      { frequencyHz: 2092, gain: 1.78 },
      { frequencyHz: 2615, gain: 1.26 },
    ]);
    expect(tone.gain).toBe(0.11);
    expect(tone.repeat).toBe(1);
  });

  it("B8-SND-001 OQ-1424 the in-phase sum of the amplitudes of tone-nibp-done is 1.012, a little above 1, as the table of 12 gives it", () => {
    const tone = TONES["tone-nibp-done"];
    const summed = 1 + (tone.partials ?? []).reduce((sum, partial) => sum + partial.gain, 0);
    expect(summed * (tone.gain ?? 1)).toBeCloseTo(1.012, 3);
  });

  it("B8-SND-001 tone-startup: the working default, square, one 500 ms beep of 397 Hz, one pass", () => {
    const tone = TONES["tone-startup"];
    expect(tone.waveform).toBe("square");
    expect(tone.segments).toEqual([{ type: "tone", startHz: 397, endHz: 397, durationMs: 500 }]);
    expect(tone.repeat).toBe(1);
  });

  it("B8-SND-001 tone-power-fail: the working default, square, 510 Hz 200 ms on and 200 ms off, continuous", () => {
    const tone = TONES["tone-power-fail"];
    expect(tone.waveform).toBe("square");
    expect(tone.segments).toEqual([
      { type: "tone", startHz: 510, endHz: 510, durationMs: 200 },
      { type: "silence", durationMs: 200 },
    ]);
    expect(tone.repeat).toBe("continuous");
  });

  it("B8-SND-001 tone-touch: the working default, sine, one 20 ms click of 1000 Hz, one pass", () => {
    const tone = TONES["tone-touch"];
    expect(tone.waveform).toBe("sine");
    expect(tone.segments).toEqual([{ type: "tone", startHz: 1000, endHz: 1000, durationMs: 20 }]);
    expect(tone.repeat).toBe(1);
  });

  it("B8-SND-001 every tone is a valid ToneDefinition for the audio service, and the one-pass tones last as the table says", () => {
    const audio = createRecordingAudioService(createFakeClock(0));
    for (const id of TONE_IDS) {
      expect(() => {
        audio.playTone(entryOf(TONES, id));
      }, id).not.toThrow();
    }
    expect(toneTotalDurationMs(TONES["tone-nibp-done"])).toBe(190);
    expect(toneTotalDurationMs(TONES["tone-alarm-low"])).toBe(500);
  });
});

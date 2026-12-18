import { describe, expect, it } from "vitest";

import {
  createFakeClock,
  createRecordingAudioService,
  tonePassDurationMs,
  toneTotalDurationMs,
} from "@openresus/device-sdk";
import type { ToneDefinition } from "@openresus/device-sdk";

import { entryOf } from "../lookup.js";
import {
  FACTORY_INTERVAL_S,
  TONES,
  TONE_IDS,
  alarmTone,
  chargingTone,
  pulsePitchHz,
  pulseTone,
} from "./tone-table.js";

/** Plays a tone on the recording audio service, which validates it like the real one (D3-SND-001). */
function assertValidTone(tone: ToneDefinition): void {
  createRecordingAudioService(createFakeClock(0)).playTone(tone);
}

/** The partials of a tone as `[frequency, gain]` pairs. */
function partialsOf(tone: ToneDefinition): readonly (readonly [number, number])[] {
  return (tone.partials ?? []).map((partial) => [partial.frequencyHz, partial.gain]);
}

/** The segments of a tone as text: a burst from 440 to 450 Hz of 10 ms is `t440-450x10`, a silence of 10 ms `s10`. */
function segmentsOf(tone: ToneDefinition): readonly string[] {
  return tone.segments.map((segment) =>
    segment.type === "silence"
      ? `s${String(segment.durationMs)}`
      : `t${String(segment.startHz)}-${String(segment.endHz)}x${String(segment.durationMs)}`,
  );
}

const ALARM_PARTIALS = [
  [1198.8, 0.4],
  [1798.2, 1],
  [2397.6, 0.34],
  [2997, 0.03],
] as const;

const QRS_PARTIALS = [
  [1304.6, 0.35],
  [1956.9, 1.68],
  [2609.2, 0.3],
  [3261.5, 0.07],
] as const;

describe("MonitorD3 tone table", () => {
  it("D3-SND-001 has the twelve tones of 12, each under its own id", () => {
    expect([...TONE_IDS]).toEqual([
      "tone-key",
      "tone-startup",
      "tone-charging",
      "tone-charge-done",
      "tone-alarm-high",
      "tone-alarm-medium",
      "tone-alarm-low",
      "tone-alarm-reminder",
      "tone-qrs",
      "tone-pulse",
      "tone-nibp-done",
      "tone-metronome",
    ]);
    for (const id of TONE_IDS) {
      expect(entryOf(TONES, id).id).toBe(id);
      expect(() => {
        assertValidTone(entryOf(TONES, id));
      }, id).not.toThrow();
    }
  });

  it("D3-SND-001 tone-key is a 1012 Hz sine of 90 ms, played once", () => {
    const tone = TONES["tone-key"];
    expect(tone.waveform).toBe("sine");
    expect(segmentsOf(tone)).toEqual(["t1012-1012x90"]);
    expect(tone.repeat).toBe(1);
    expect(tone.partials).toBeUndefined();
  });

  it("D3-SND-001 tone-startup and tone-alarm-reminder are one 599.4 Hz pulse of 210 ms with the alarm timbre", () => {
    for (const id of ["tone-startup", "tone-alarm-reminder"] as const) {
      const tone = entryOf(TONES, id);
      expect(segmentsOf(tone), id).toEqual(["t599.4-599.4x210"]);
      expect(partialsOf(tone), id).toEqual(ALARM_PARTIALS);
      expect(tone.gain, id).toBe(0.36);
      expect(tone.waveform, id).toBe("sine");
      expect(tone.repeat, id).toBe(1);
    }
  });

  it("D3-SND-001 tone-qrs and tone-nibp-done use the QRS timbre at 652.3 Hz, 55 ms and 210 ms", () => {
    expect(segmentsOf(TONES["tone-qrs"])).toEqual(["t652.3-652.3x55"]);
    expect(segmentsOf(TONES["tone-nibp-done"])).toEqual(["t652.3-652.3x210"]);
    for (const id of ["tone-qrs", "tone-nibp-done"] as const) {
      expect(partialsOf(entryOf(TONES, id)), id).toEqual(QRS_PARTIALS);
      expect(entryOf(TONES, id).gain, id).toBe(0.29);
      expect(entryOf(TONES, id).repeat, id).toBe(1);
    }
  });

  it("D3-SND-001 the QRS partials above 1 relative to the fundamental pass the validation of the audio service as they are", () => {
    const strongest = Math.max(...partialsOf(TONES["tone-qrs"]).map(([, gain]) => gain));
    expect(strongest).toBe(1.68);
    expect(() => {
      assertValidTone(TONES["tone-qrs"]);
    }).not.toThrow();
  });

  it("D3-SND-001 tone-charge-done is a sine of 1761.3 Hz, 365 ms on and 435 ms off, continuous, with its five partials", () => {
    const tone = TONES["tone-charge-done"];
    expect(tone.waveform).toBe("sine");
    expect(segmentsOf(tone)).toEqual(["t1761.3-1761.3x365", "s435"]);
    expect(partialsOf(tone)).toEqual([
      [880.7, 0.6],
      [1320.9, 0.27],
      [2201.5, 0.11],
      [440.4, 0.07],
    ]);
    expect(tone.gain).toBe(0.49);
    expect(tone.repeat).toBe("continuous");
    expect(tonePassDurationMs(tone)).toBe(800);
  });

  it("D3-SND-001 tone-metronome is a 30 ms sine at 620 Hz with a partial at 1650 Hz of gain 0.63 and an overall gain of 0.61", () => {
    const tone = TONES["tone-metronome"];
    expect(segmentsOf(tone)).toEqual(["t620-620x30"]);
    expect(partialsOf(tone)).toEqual([[1650, 0.63]]);
    expect(tone.gain).toBe(0.61);
    expect(tone.repeat).toBe(1);
  });

  it("D3-SND-001 tone-alarm-high is two groups of 3 + 2 pulses of 160 ms with a silence of 9860 ms, 13 500 ms in all, continuous", () => {
    const tone = TONES["tone-alarm-high"];
    const group = [
      "t599.4-599.4x160",
      "s90",
      "t599.4-599.4x160",
      "s90",
      "t599.4-599.4x160",
      "s360",
      "t599.4-599.4x160",
      "s90",
      "t599.4-599.4x160",
    ];
    expect(segmentsOf(tone)).toEqual([...group, "s780", ...group, "s9860"]);
    expect(tonePassDurationMs(tone)).toBe(13_500);
    expect(tone.repeat).toBe("continuous");
    expect(partialsOf(tone)).toEqual(ALARM_PARTIALS);
    expect(tone.gain).toBe(0.36);
    expect(toneTotalDurationMs(tone)).toBeUndefined();
  });

  it("D3-SND-001 tone-alarm-medium is three pulses of 210 ms 210 ms apart with a silence of 19 950 ms, 21 000 ms in all, continuous", () => {
    const tone = TONES["tone-alarm-medium"];
    expect(segmentsOf(tone)).toEqual([
      "t599.4-599.4x210",
      "s210",
      "t599.4-599.4x210",
      "s210",
      "t599.4-599.4x210",
      "s19950",
    ]);
    expect(tonePassDurationMs(tone)).toBe(21_000);
    expect(tone.repeat).toBe("continuous");
  });

  it("D3-SND-001 tone-alarm-low is one pulse of 210 ms and a silence of 19 790 ms, 20 000 ms in all, continuous", () => {
    const tone = TONES["tone-alarm-low"];
    expect(segmentsOf(tone)).toEqual(["t599.4-599.4x210", "s19790"]);
    expect(tonePassDurationMs(tone)).toBe(20_000);
    expect(tone.repeat).toBe("continuous");
  });

  it("D3-SND-006 tone-charging is a square burst from 400 Hz to 400 + 21.5 x t Hz over t: 5.2 s gives 511.8 Hz, 1.24 s gives 426.66 Hz", () => {
    const long = chargingTone(5.2);
    expect(long.waveform).toBe("square");
    expect(long.repeat).toBe(1);
    expect(long.segments).toHaveLength(1);
    const [burst] = long.segments;
    expect(burst).toMatchObject({ type: "tone", startHz: 400, durationMs: 5200 });
    expect(burst?.type === "tone" ? burst.endHz : 0).toBeCloseTo(511.8, 6);
    const short = chargingTone(1.24).segments[0];
    expect(short).toMatchObject({ type: "tone", startHz: 400, durationMs: 1240 });
    expect(short?.type === "tone" ? short.endHz : 0).toBeCloseTo(426.66, 6);
    expect(TONES["tone-charging"]).toEqual(long);
  });

  it("D3-SND-011 the final silence of a pass is the factory silence plus the set interval minus the factory interval: high 3, 10 and 15 s", () => {
    expect(FACTORY_INTERVAL_S).toEqual({ high: 10, medium: 20, low: 20 });
    const finalSilence = (tone: ToneDefinition): number => tone.segments.at(-1)?.durationMs ?? 0;
    expect(finalSilence(alarmTone("high", 3))).toBe(2860);
    expect(finalSilence(alarmTone("high", 10))).toBe(9860);
    expect(finalSilence(alarmTone("high", 15))).toBe(14_860);
  });

  it("D3-SND-011 the final silence follows the interval for medium 3, 20 and 30 s and low 16, 20 and 30 s", () => {
    const finalSilence = (tone: ToneDefinition): number => tone.segments.at(-1)?.durationMs ?? 0;
    expect(finalSilence(alarmTone("medium", 3))).toBe(2950);
    expect(finalSilence(alarmTone("medium", 20))).toBe(19_950);
    expect(finalSilence(alarmTone("medium", 30))).toBe(29_950);
    expect(finalSilence(alarmTone("low", 16))).toBe(15_790);
    expect(finalSilence(alarmTone("low", 20))).toBe(19_790);
    expect(finalSilence(alarmTone("low", 30))).toBe(29_790);
    expect(tonePassDurationMs(alarmTone("high", 3))).toBe(6500);
  });

  it("D3-SND-015 the pulse pitch is 652.3 Hz at 100 %, 587.07 Hz at 90 % and 0 Hz at 0 %", () => {
    expect(pulsePitchHz(100)).toBe(652.3);
    expect(pulsePitchHz(90)).toBe(587.07);
    expect(pulsePitchHz(0)).toBe(0);
  });

  it("D3-SND-015 the pulse tone has the QRS timbre on the pitch of the SpO2: partials at 2, 3, 4 and 5 times it, 55 ms", () => {
    const tone = pulseTone(90);
    const [burst] = tone.segments;
    expect(burst).toMatchObject({ type: "tone", durationMs: 55 });
    expect(burst).toMatchObject({ startHz: 587.07, endHz: 587.07 });
    expect(partialsOf(tone)).toEqual([
      [1174.14, 0.35],
      [1761.21, 1.68],
      [2348.28, 0.3],
      [2935.35, 0.07],
    ]);
    expect(tone.gain).toBe(0.29);
    expect(TONES["tone-pulse"]).toEqual(pulseTone(100));
  });

  it("D3-SND-024 no definition carries an envelope: a tone has one flat gain, segments of steady or swept pitch and fixed partials only", () => {
    const allowed = ["gain", "id", "partials", "repeat", "segments", "waveform"];
    for (const id of TONE_IDS) {
      const keys = Object.keys(entryOf(TONES, id)).sort();
      expect(
        keys.every((key) => allowed.includes(key)),
        id,
      ).toBe(true);
    }
    for (const id of TONE_IDS) {
      for (const segment of entryOf(TONES, id).segments) {
        expect(Object.keys(segment).sort(), id).toEqual(
          segment.type === "silence"
            ? ["durationMs", "type"]
            : ["durationMs", "endHz", "startHz", "type"],
        );
      }
    }
  });
});

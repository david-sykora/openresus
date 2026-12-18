import { describe, expect, it } from "vitest";

import { toneTotalDurationMs, tonePassDurationMs } from "@openresus/device-sdk";
import type { ToneDefinition } from "@openresus/device-sdk";

import { VOICE_IDS } from "../machine/effects.js";
import { gainOfStep, spo2PulseHz, toneDefinition } from "./tones.js";
import { FALLBACK_VOICE_LOCALE, VOICE_PACKS, voiceUrl } from "./voice-files.js";

import type { ToneId } from "../machine/effects.js";
import type { ToneVolumes } from "./tones.js";

const FULL: ToneVolumes = { alarm: 10, qrs: 10, spo2: 10 };

function definition(id: ToneId, spo2Percent?: number): ToneDefinition {
  const found = toneDefinition({
    id,
    volumes: FULL,
    ...(spo2Percent === undefined ? {} : { spo2Percent }),
  });
  if (found === undefined) {
    throw new Error(`No definition of ${id}`);
  }
  return found;
}

describe("L15-SND-008 tone parameters", () => {
  it("L15-SND-008 tone-power-on is 1000 Hz for 0.45 s, once", () => {
    expect(definition("tone-power-on")).toMatchObject({
      segments: [{ type: "tone", startHz: 1000, endHz: 1000, durationMs: 450 }],
      repeat: 1,
    });
  });

  it("L15-SND-008 tone-charging sweeps 410 Hz to 710 Hz at 2.9 s and 885 Hz at 5.7 s", () => {
    const { segments } = definition("tone-charging");
    expect(segments.slice(0, 2)).toEqual([
      { type: "tone", startHz: 410, endHz: 710, durationMs: 2900 },
      { type: "tone", startHz: 710, endHz: 885, durationMs: 2800 },
    ]);
  });

  it("L15-SND-008 tone-charging continues with the last slope after 5.7 s (OQ-164)", () => {
    const tail = definition("tone-charging").segments[2];
    expect(tail).toMatchObject({ type: "tone", startHz: 885, durationMs: 7300 });
    expect(tail?.type === "tone" ? tail.endHz : 0).toBeCloseTo(885 + 62.5 * 7.3, 6);
  });

  it("L15-SND-008 tone-charged is 440 Hz with partials, 0.28 s on, 0.24 s off, continuous", () => {
    const charged = definition("tone-charged");
    expect(charged.segments).toEqual([
      { type: "tone", startHz: 440, endHz: 440, durationMs: 280 },
      { type: "silence", durationMs: 240 },
    ]);
    expect(charged.partials?.map((partial) => partial.frequencyHz)).toEqual([880, 2200, 2641]);
    expect(charged.repeat).toBe("continuous");
    expect(charged.waveform ?? "sine").toBe("sine");
  });

  it("L15-SND-008 tone-alert is two 1000 Hz square bursts of 100 ms with 100 ms between", () => {
    const alert = definition("tone-alert");
    expect(alert.waveform).toBe("square");
    expect(alert.segments).toEqual([
      { type: "tone", startHz: 1000, endHz: 1000, durationMs: 100 },
      { type: "silence", durationMs: 100 },
      { type: "tone", startHz: 1000, endHz: 1000, durationMs: 100 },
    ]);
    expect(tonePassDurationMs(alert)).toBe(300);
  });

  it("L15-SND-008 tone-alert before a voice ends with a 140 ms silence", () => {
    const withVoice = toneDefinition({ id: "tone-alert", volumes: FULL, voiceFollows: true });
    expect(withVoice === undefined ? 0 : tonePassDurationMs(withVoice)).toBe(440);
  });

  it("L15-SND-008 tone-qrs is 1397 Hz for 100 ms", () => {
    expect(definition("tone-qrs").segments).toEqual([
      { type: "tone", startHz: 1397, endHz: 1397, durationMs: 100 },
    ]);
  });

  it("L15-SND-008 tone-spo2-pulse is 50 ms long and rises from 400 Hz at 50 % to 1000 Hz at 100 %", () => {
    expect(spo2PulseHz(50)).toBe(400);
    expect(spo2PulseHz(75)).toBe(700);
    expect(spo2PulseHz(100)).toBe(1000);
    expect(spo2PulseHz(30)).toBe(400);
    expect(spo2PulseHz(120)).toBe(1000);
    const pulse = definition("tone-spo2-pulse", 90);
    expect(pulse.segments).toEqual([{ type: "tone", startHz: 880, endHz: 880, durationMs: 50 }]);
  });

  it("L15-SND-008 the priority tones keep the table values", () => {
    expect(toneTotalDurationMs(definition("tone-priority3"))).toBe(100 * 3 + 150 * 2 + 200);
    expect(definition("tone-priority2").segments[0]).toMatchObject({ startHz: 698, endHz: 698 });
    expect(definition("tone-priority1").segments).toHaveLength(4);
    expect(definition("tone-apnea-onset").segments).toEqual([
      { type: "tone", startHz: 1046, endHz: 1046, durationMs: 500 },
    ]);
  });

  it("L15-SND-008 the metronome tock is a recording and has no synthesiser definition", () => {
    expect(toneDefinition({ id: "tone-metronome-tock", volumes: FULL })).toBeUndefined();
  });
});

describe("L15-SND-004 volume steps", () => {
  it("L15-SND-004 maps the 11 steps 0 to 10 linearly to the gain 0 to 1", () => {
    expect([0, 1, 5, 10].map(gainOfStep)).toEqual([0, 0.1, 0.5, 1]);
    expect(gainOfStep(-3)).toBe(0);
    expect(gainOfStep(12)).toBe(1);
  });
});

describe("L15-SND-006 voice recordings", () => {
  it("L15-SND-006 finds the English recordings of the prompts that have one", () => {
    expect(voiceUrl("en", "voice-shock-advised")).toMatch(/voice-shock-advised.*\.mp3$/);
    expect(voiceUrl("cs", "voice-no-shock-advised")).toMatch(/voice-no-shock-advised.*\.mp3$/);
    expect(VOICE_PACKS.has(FALLBACK_VOICE_LOCALE)).toBe(true);
  });

  it("L15-SND-001 L15-CPR-003 maps every voice prompt to a file", () => {
    for (const id of VOICE_IDS) {
      expect(voiceUrl("en", id), id).toMatch(/voice-[a-z-]+.*\.mp3$/u);
    }
    expect(voiceUrl("en", "voice-ventilate")).toMatch(
      /voice-ventilate\.[^/]*mp3$|voice-ventilate-[^o]/u,
    );
    expect(voiceUrl("en", "voice-ventilate-once")).toMatch(/voice-ventilate-once.*\.mp3$/u);
  });

  it("L15-SND-001 the Czech pack falls back to the English recordings of the prompts", () => {
    expect(voiceUrl("cs", "voice-ventilate")).toBe(voiceUrl("en", "voice-ventilate"));
  });
});

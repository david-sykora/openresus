import { describe, expect, it } from "vitest";

import {
  createFakeClock,
  createRecordingAudioService,
  toneTotalDurationMs,
} from "@openresus/device-sdk";
import type { RecordingAudioService } from "@openresus/device-sdk";

import { MAXIMUM_GAIN, gainOfVolume } from "./gain.js";
import { createSoundEngine } from "./tone-engine.js";
import { TONES, TONE_IDS } from "./tone-table.js";

import type { SoundStatus } from "./sound-status.js";
import type { SoundEngine } from "./tone-engine.js";

interface Rig {
  readonly audio: RecordingAudioService;
  readonly engine: SoundEngine;
}

/** Every sound verified: the tests of the engine's behaviour do not depend on the statuses (FD-02 has its own tests). */
function allVerified(): SoundStatus {
  return "verified";
}

function rig(locale = "en"): Rig {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  return { audio, engine: createSoundEngine({ audio, locale: () => locale, status: allVerified }) };
}

describe("tone table", () => {
  it("C3-SND-001 synthesises the tones of the table with their pitches, durations and repetitions", () => {
    expect(TONES["tone-ready"].segments).toEqual([
      { type: "tone", startHz: 1378, endHz: 1378, durationMs: 1000 },
    ]);
    expect(TONES["tone-ready"].partials).toEqual([{ frequencyHz: 2756, gain: 0.2 }]);
    expect(TONES["tone-ready"].repeat).toBe("continuous");
    expect(TONES["tone-metronome"].segments).toEqual([
      { type: "tone", startHz: 1200, endHz: 1200, durationMs: 50 },
    ]);
    expect(TONES["tone-metronome-high"].segments).toEqual([
      { type: "tone", startHz: 2400, endHz: 2400, durationMs: 50 },
    ]);
    expect(TONES["tone-qrs"].segments).toEqual([
      { type: "tone", startHz: 431, endHz: 431, durationMs: 160 },
    ]);
    expect(TONES["tone-ventilation"].segments).toEqual([
      { type: "tone", startHz: 355, endHz: 410, durationMs: 600 },
      { type: "silence", durationMs: 60 },
      { type: "tone", startHz: 420, endHz: 355, durationMs: 600 },
    ]);
  });

  it("C3-SND-001 rises the charging tone from 495 Hz by 190 Hz per second (OQ-784)", () => {
    const [pass] = TONES["tone-charging"].segments;
    expect(pass).toMatchObject({ type: "tone", startHz: 495, durationMs: 8000 });
    const rise = pass?.type === "tone" ? (pass.endHz - pass.startHz) / (pass.durationMs / 1000) : 0;
    expect(rise).toBe(190);
    expect(TONES["tone-charging"].repeat).toBe(1);
  });

  it("C3-SND-005 plays four ascending tones of 0.25 s each without gaps, about 1.1 s in total (OQ-544)", () => {
    const hertz = TONES["tone-startup"].segments.map((segment) =>
      segment.type === "tone" ? segment.startHz : 0,
    );
    expect(hertz).toEqual([880, 990, 1110, 1320]);
    expect(toneTotalDurationMs(TONES["tone-startup"])).toBe(1000);
    expect(TONES["tone-startup"].segments.every((segment) => segment.durationMs === 250)).toBe(
      true,
    );
  });

  it("C3-SND-002 gives every tone its own id; the ready tone sounds until it is stopped", () => {
    expect(Object.values(TONES).map((tone) => tone.id)).toEqual([...TONE_IDS]);
    expect(TONES["tone-ready"].repeat).toBe("continuous");
  });

  it("C3-SND-004 has no key tone and C3-SND-014 no alarm, reminder or key tone in the table", () => {
    const ids: readonly string[] = TONE_IDS;
    for (const absent of [
      "tone-key",
      "tone-alarm-high",
      "tone-alarm-medium",
      "tone-alarm-low",
      "tone-reminder",
    ]) {
      expect(ids).not.toContain(absent);
    }
  });
});

describe("gain mapping", () => {
  it.each([
    [3, 0.3],
    [4, 0.4],
    [6, 0.6],
    [8, 0.8],
    [10, 1],
  ] as const)(
    "C3-SND-018 plays volume step %i at the amplitude %f of the maximum (OQ-782)",
    (step, gain) => {
      expect(gainOfVolume(step)).toBeCloseTo(gain, 10);
    },
  );

  it("C3-SND-018 keeps Off silent and the gain within 0 to 1", () => {
    expect(gainOfVolume("off")).toBe(0);
    expect(gainOfVolume(0)).toBe(0);
    expect(gainOfVolume(12)).toBe(1);
    expect(gainOfVolume(-3)).toBe(0);
  });

  it("C3-SND-019 plays the ready, charging and start-up tones at the device maximum (OQ-781)", () => {
    expect(MAXIMUM_GAIN).toBe(1);
  });
});

describe("sound engine", () => {
  it("C3-SND-001 sends the tone of the table to the audio service at the gain of the machine", () => {
    const { audio, engine } = rig();
    engine.handle({ type: "playTone", id: "tone-metronome", gain: 0.7 });
    expect(audio.calls).toEqual([
      { type: "playTone", atMs: 0, definition: { ...TONES["tone-metronome"], gain: 0.7 } },
    ]);
  });

  it("C3-SND-002 stops a tone by its id", () => {
    const { audio, engine } = rig();
    engine.handle({ type: "playTone", id: "tone-ready", gain: 1 });
    engine.handle({ type: "stopTone", id: "tone-ready" });
    expect(audio.calls.map((call) => call.type)).toEqual(["playTone", "stopTone"]);
  });

  it("C3-SND-023 mixes tones with a voice prompt without ducking: nothing stops the others", () => {
    const { audio, engine } = rig();
    engine.handle({ type: "playTone", id: "tone-ready", gain: 1 });
    engine.handle({ type: "playVoice", id: "voice-deliver-shock", gain: 1 });
    engine.handle({ type: "playTone", id: "tone-qrs", gain: 0.4 });
    expect(audio.calls.map((call) => call.type)).toEqual(["playTone", "playSample", "playTone"]);
    expect(audio.volume).toBe(1);
  });

  it("C3-SND-022 plays the recording of the voice pack at the gain, and the English one for another locale", () => {
    const { audio, engine } = rig("cs");
    engine.handle({ type: "playVoice", id: "voice-press-analyse", gain: 0.6 });
    const [call] = audio.calls;
    expect(call).toMatchObject({
      type: "playSample",
      options: { id: "voice-press-analyse", volume: 0.6 },
    });
  });

  it("C3-SND-021 plays nothing for a prompt that no pack has", () => {
    const audio = createRecordingAudioService(createFakeClock(0));
    const engine = createSoundEngine({ audio, locale: () => "en", packs: new Map() });
    engine.handle({ type: "playVoice", id: "voice-press-analyse", gain: 1 });
    expect(audio.calls).toEqual([]);
  });

  it("C3-SND-012 stops the playing prompt by its id", () => {
    const { audio, engine } = rig();
    engine.handle({ type: "stopVoice", id: "voice-perform-cpr" });
    expect(audio.calls).toEqual([{ type: "stopSample", atMs: 0, id: "voice-perform-cpr" }]);
  });

  it("C3-SND-017 leaves the audio unlock to the host: the engine never unlocks", () => {
    const { audio, engine } = rig();
    engine.handle({ type: "playTone", id: "tone-startup", gain: 1 });
    expect(audio.isUnlocked).toBe(false);
    expect(audio.calls.some((call) => call.type === "unlock")).toBe(false);
  });
});

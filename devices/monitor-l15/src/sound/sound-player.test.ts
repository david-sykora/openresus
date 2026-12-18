import { describe, expect, it } from "vitest";

import { createRecordingAudioService, toneTotalDurationMs } from "@openresus/device-sdk";
import type {
  AudioCall,
  PlaySampleCall,
  PlayToneCall,
  ToneDefinition,
} from "@openresus/device-sdk";
import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";

import { createSoundPlayer } from "./sound-player.js";
import { VOICE_SAMPLE_ID } from "./voice-channel.js";

import type { SoundStatus } from "./sound-status.js";
import type { ToneVolumes } from "./tones.js";
import type { VoicePack } from "./voice-files.js";

const FULL: ToneVolumes = { alarm: 10, qrs: 10, spo2: 10 };
const PACKS: ReadonlyMap<string, VoicePack> = new Map<string, VoicePack>([
  [
    "en",
    new Map([
      ["voice-analyzing", "en/analyzing.mp3"],
      ["voice-shock-advised", "en/shock.mp3"],
      ["voice-ventilate", "en/ventilate.mp3"],
      ["voice-ventilate-once", "en/ventilate-once.mp3"],
    ]),
  ],
  ["cs", new Map([["voice-shock-advised", "cs/shock.mp3"]])],
]);

/** Every sound verified: the tests of the player's behaviour do not depend on the statuses (sound-status.test.ts covers those). */
function allVerified(): SoundStatus {
  return "verified";
}

interface Rig {
  readonly clock: FakeClock;
  readonly calls: () => readonly AudioCall[];
  readonly tones: () => readonly PlayToneCall[];
  readonly samples: () => readonly PlaySampleCall[];
  readonly player: ReturnType<typeof createSoundPlayer>;
}

function rig(volumes: ToneVolumes = FULL, locale = "en"): Rig {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const player = createSoundPlayer({
    audio,
    clock,
    locale: () => locale,
    volumes: () => volumes,
    packs: PACKS,
    status: allVerified,
  });
  const callsOf = (): readonly AudioCall[] => audio.calls;
  return {
    clock,
    player,
    calls: callsOf,
    tones: () => audio.calls.filter((call): call is PlayToneCall => call.type === "playTone"),
    samples: () => audio.calls.filter((call): call is PlaySampleCall => call.type === "playSample"),
  };
}

function definitionOf(call: PlayToneCall | undefined): ToneDefinition {
  if (call === undefined) {
    throw new Error("The tone was not played");
  }
  return call.definition;
}

describe("L15-SND-001 charging tone", () => {
  it("L15-SND-001 plays the charging sweep from the charge start and cuts it when charging ends", () => {
    const { player, tones, calls, clock } = rig();
    player.handle({ type: "playTone", id: "tone-charging" });
    clock.advanceBy(2900);
    player.handle({ type: "stopTone", id: "tone-charging" });
    expect(definitionOf(tones()[0]).id).toBe("tone-charging");
    expect(calls().map((call) => `${call.type}@${String(call.atMs)}`)).toEqual([
      "playTone@0",
      "stopTone@2900",
    ]);
  });

  it("L15-SND-001 covers the longest charge so that the tone lasts the whole charge", () => {
    const { player, tones } = rig();
    player.handle({ type: "playTone", id: "tone-charging" });
    // 360 J at 10 s, multiplied by 1.3 with low batteries (L15-MAN-012, L15-MAN-013).
    expect(toneTotalDurationMs(definitionOf(tones()[0]))).toBeGreaterThanOrEqual(13_000);
  });

  it("L15-SND-001 ends the charging tone and starts the charged tone at charge completion", () => {
    const { player, calls, clock } = rig();
    player.handle({ type: "playTone", id: "tone-charging" });
    clock.advanceBy(5700);
    player.handle({ type: "stopTone", id: "tone-charging" });
    player.handle({ type: "playTone", id: "tone-charged" });
    expect(calls().map((call) => `${call.type}@${String(call.atMs)}`)).toEqual([
      "playTone@0",
      "stopTone@5700",
      "playTone@5700",
    ]);
  });
});

describe("L15-SND-002 alert tone before a voice prompt", () => {
  it("L15-SND-002 plays the alert tone with its 140 ms gap and starts the voice after the pass", () => {
    const { player, tones, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-shock-advised" });
    const alert = definitionOf(tones()[0]);
    expect(alert.id).toBe("tone-alert");
    expect(alert.segments.at(-1)).toEqual({ type: "silence", durationMs: 140 });
    expect(samples()).toHaveLength(0);
    clock.advanceBy(439);
    expect(samples()).toHaveLength(0);
    clock.advanceBy(1);
    expect(samples().map((call) => [call.atMs, call.url, call.options.id])).toEqual([
      [440, "en/shock.mp3", VOICE_SAMPLE_ID],
    ]);
  });

  it("L15-SND-002 plays the alert tone alone when the voice file is missing", () => {
    const { player, tones, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-start-cpr" });
    clock.advanceBy(5000);
    const alert = definitionOf(tones()[0]);
    expect(alert.segments).toHaveLength(3);
    expect(samples()).toHaveLength(0);
  });
});

describe("L15-SND-003 voice prompts do not overlap", () => {
  it("L15-SND-003 cancels the playing prompt when a new one starts", () => {
    const { player, calls, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-shock-advised" });
    clock.advanceBy(440);
    player.handle({ type: "playVoice", id: "voice-connect-electrodes" });
    const stops = calls().filter((call) => call.type === "stopSample");
    expect(stops.map((call) => call.atMs)).toContain(440);
    expect(samples()).toHaveLength(1);
  });

  it("L15-SND-003 cancels a prompt that still waits for its alert tone", () => {
    const { player, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-shock-advised" });
    clock.advanceBy(200);
    player.handle({ type: "playVoice", id: "voice-analyzing" });
    clock.advanceBy(1000);
    expect(samples().map((call) => call.url)).toEqual(["en/analyzing.mp3"]);
  });

  it("L15-SND-003 does not interrupt voice-analyzing with its own repeats", () => {
    const { player, tones, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-analyzing" });
    clock.advanceBy(440);
    player.handle({ type: "playVoice", id: "voice-analyzing" });
    clock.advanceBy(1000);
    expect(tones()).toHaveLength(1);
    expect(samples()).toHaveLength(1);
  });

  it("L15-SND-003 lets another prompt cancel voice-analyzing", () => {
    const { player, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-analyzing" });
    clock.advanceBy(440);
    player.handle({ type: "playVoice", id: "voice-shock-advised" });
    clock.advanceBy(440);
    expect(samples().map((call) => call.url)).toEqual(["en/analyzing.mp3", "en/shock.mp3"]);
  });

  it("L15-SND-003 plays voice-analyzing again after stopVoice", () => {
    const { player, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-analyzing" });
    clock.advanceBy(440);
    player.handle({ type: "stopVoice" });
    player.handle({ type: "playVoice", id: "voice-analyzing" });
    clock.advanceBy(440);
    expect(samples()).toHaveLength(2);
  });
});

describe("L15-SND-004 volumes", () => {
  it("L15-SND-004 sets the gain of tones and prompts from the alarm volume in linear steps", () => {
    const { player, tones, samples, clock } = rig({ alarm: 5, qrs: 10, spo2: 10 });
    player.handle({ type: "playTone", id: "tone-power-on" });
    player.handle({ type: "playVoice", id: "voice-shock-advised" });
    clock.advanceBy(440);
    expect(tones().map((call) => call.definition.gain)).toEqual([0.5, 0.5]);
    expect(samples().map((call) => call.options.volume)).toEqual([0.5]);
  });

  it("L15-SND-004 plays nothing at alarm volume 0", () => {
    const { player, calls, clock } = rig({ alarm: 0, qrs: 10, spo2: 10 });
    player.handle({ type: "playTone", id: "tone-power-on" });
    player.handle({ type: "playVoice", id: "voice-shock-advised" });
    clock.advanceBy(1000);
    expect(
      calls().filter((call) => call.type === "playTone" || call.type === "playSample"),
    ).toEqual([]);
  });

  it("L15-SND-004 keeps priority 1 at full volume whatever the alarm volume", () => {
    const { player, tones } = rig({ alarm: 3, qrs: 10, spo2: 10 });
    player.handle({ type: "playTone", id: "tone-priority1" });
    expect(definitionOf(tones()[0]).gain).toBeUndefined();
  });

  it("L15-SND-004 takes the QRS and SpO2 pulse levels from their own volumes", () => {
    const { player, tones } = rig({ alarm: 1, qrs: 4, spo2: 7 });
    player.handle({ type: "playTone", id: "tone-qrs" });
    player.handle({ type: "playTone", id: "tone-spo2-pulse", value: 100 });
    expect(tones().map((call) => call.definition.gain)).toEqual([0.4, 0.7]);
  });
});

describe("L15-SND-006 voice packs per locale", () => {
  it("L15-SND-006 plays the recording of the locale of the device", () => {
    const { player, samples, clock } = rig(FULL, "cs");
    player.handle({ type: "playVoice", id: "voice-shock-advised" });
    clock.advanceBy(440);
    expect(samples().map((call) => call.url)).toEqual(["cs/shock.mp3"]);
  });

  it("L15-SND-006 falls back to the English recording when the locale has none", () => {
    const { player, samples, clock } = rig(FULL, "cs");
    player.handle({ type: "playVoice", id: "voice-analyzing" });
    clock.advanceBy(440);
    expect(samples().map((call) => call.url)).toEqual(["en/analyzing.mp3"]);
  });

  it("L15-SND-006 falls back to English for a locale without a pack", () => {
    const { player, samples, clock } = rig(FULL, "de");
    player.handle({ type: "playVoice", id: "voice-shock-advised" });
    clock.advanceBy(440);
    expect(samples().map((call) => call.url)).toEqual(["en/shock.mp3"]);
  });
});

describe("L15-SND-007 scheduling through the injected clock", () => {
  it("L15-SND-007 starts nothing by itself: the voice follows the fake clock only", () => {
    const { player, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-shock-advised" });
    expect(samples()).toHaveLength(0);
    clock.advanceBy(440);
    expect(samples()).toHaveLength(1);
  });

  it("L15-SND-007 cancels the scheduled voice when the player is disposed", () => {
    const { player, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-shock-advised" });
    player.dispose();
    clock.advanceBy(1000);
    expect(samples()).toHaveLength(0);
  });
});

describe("L15-SND-010 charged tone", () => {
  it("L15-SND-010 starts the charged tone as a continuous pattern and stops it on request", () => {
    const { player, tones, calls, clock } = rig();
    player.handle({ type: "playTone", id: "tone-charged" });
    clock.advanceBy(8000);
    player.handle({ type: "stopTone", id: "tone-charged" });
    expect(definitionOf(tones()[0]).repeat).toBe("continuous");
    expect(calls().at(-1)).toMatchObject({ type: "stopTone", id: "tone-charged", atMs: 8000 });
  });
});

describe("the metronome sounds", () => {
  it("L15-CPR-008 L15-SND-004 plays the tock as a sample with the gain of the alarm volume", () => {
    const { player, samples } = rig({ alarm: 3, qrs: 10, spo2: 10 });
    player.handle({ type: "playTone", id: "tone-metronome-tock" });
    expect(samples().map((call) => [call.options.id, call.options.volume])).toEqual([
      ["tone-metronome-tock", 0.3],
    ]);
  });

  it("L15-CPR-008 plays no tock at alarm volume 0", () => {
    const { player, samples } = rig({ alarm: 0, qrs: 10, spo2: 10 });
    player.handle({ type: "playTone", id: "tone-metronome-tock" });
    expect(samples()).toEqual([]);
  });

  it("L15-CPR-001 plays the tock at once, without an alert tone", () => {
    const { player, tones, samples } = rig();
    player.handle({ type: "playTone", id: "tone-metronome-tock" });
    expect(samples()).toHaveLength(1);
    expect(tones()).toEqual([]);
  });

  it("L15-CPR-003 plays the ventilation prompt of two ventilations after the alert tone", () => {
    const { player, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-ventilate" });
    clock.advanceBy(440);
    expect(samples().map((call) => call.url)).toEqual(["en/ventilate.mp3"]);
  });

  it("L15-CPR-003 plays the ventilation prompt of one ventilation after the alert tone", () => {
    const { player, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-ventilate-once" });
    clock.advanceBy(440);
    expect(samples().map((call) => call.url)).toEqual(["en/ventilate-once.mp3"]);
  });

  it("L15-CPR-006 stopVoice silences a ventilation prompt that waits for its alert tone", () => {
    const { player, samples, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-ventilate" });
    player.handle({ type: "stopVoice" });
    clock.advanceBy(1000);
    expect(samples()).toEqual([]);
  });

  it("L15-CPR-003 a tock does not cancel the ventilation prompt", () => {
    const { player, calls, clock } = rig();
    player.handle({ type: "playVoice", id: "voice-ventilate" });
    clock.advanceBy(440);
    const stopsBefore = calls().filter((call) => call.type === "stopSample").length;
    player.handle({ type: "playTone", id: "tone-metronome-tock" });
    expect(calls().filter((call) => call.type === "stopSample")).toHaveLength(stopsBefore);
  });
});

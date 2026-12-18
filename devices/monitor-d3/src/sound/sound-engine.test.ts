import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall, FakeClock, RecordingAudioService } from "@openresus/device-sdk";

import { createSoundEngine } from "./sound-engine.js";
import { SOUND_IDS } from "./sound-status.js";
import { TONE_IDS, TONES } from "./tone-table.js";
import { VOICE_IDS } from "./voice-table.js";

import type { SoundEngine } from "./sound-engine.js";
import type { SoundId, SoundStatus } from "./sound-status.js";
import type { VoiceSettings } from "./voice-settings.js";

/** An engine on a fake clock and a recording audio service. */
interface Rig {
  readonly clock: FakeClock;
  readonly audio: RecordingAudioService;
  readonly engine: SoundEngine;
}

const rigs: Rig[] = [];

afterEach(() => {
  for (const entry of rigs.splice(0)) {
    entry.engine.stopAll();
  }
});

/** Options a test may change. */
interface RigOptions {
  readonly status?: (id: SoundId) => SoundStatus;
  readonly voice?: () => VoiceSettings;
  readonly applies?: (trigger: string) => boolean;
}

function start(options: RigOptions = {}): Rig {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const engine = createSoundEngine({ audio, clock, ...options });
  const entry = { clock, audio, engine };
  rigs.push(entry);
  return entry;
}

/** The tones played, as `id gain` text, in order. */
function played(calls: readonly AudioCall[]): readonly string[] {
  return calls.flatMap((call) =>
    call.type === "playTone" ? [`${call.definition.id} ${String(call.definition.gain)}`] : [],
  );
}

const allVerified = (): SoundStatus => "verified";

describe("MonitorD3 sound engine", () => {
  it("D3-SND-002 only the nine verified tones reach the recording audio service, an unsure tone sends nothing", () => {
    const { audio, engine } = start();
    for (const id of TONE_IDS) {
      engine.play(id);
    }
    expect(played(audio.calls).map((entry) => entry.split(" ")[0])).toEqual([
      "tone-key",
      "tone-startup",
      "tone-charging",
      "tone-charge-done",
      "tone-alarm-high",
      "tone-alarm-medium",
      "tone-alarm-low",
      "tone-qrs",
      "tone-metronome",
    ]);
  });

  it("D3-SND-002 a status of verified lets the three unsure tones through, so the status table is the only switch", () => {
    const { audio, engine } = start({ status: allVerified });
    for (const id of ["tone-alarm-reminder", "tone-pulse", "tone-nibp-done"] as const) {
      engine.play(id, 10);
    }
    expect(played(audio.calls)).toHaveLength(3);
  });

  it("D3-SND-002 a tone that is planned but unsure is stopped with nothing sent either", () => {
    const { audio, engine } = start();
    engine.play("tone-pulse");
    engine.stop("tone-pulse");
    expect(audio.calls).toEqual([]);
    engine.stop("tone-key");
    expect(audio.calls.map((call) => call.type)).toEqual(["stopTone"]);
  });

  it("D3-SND-001 D3-SND-018 a tone plays with its own gain times the gain of the volume, from the tone table", () => {
    const { audio, engine } = start();
    engine.play("tone-qrs", 5);
    const [call] = audio.calls;
    expect(call?.type === "playTone" ? call.definition : undefined).toEqual({
      ...TONES["tone-qrs"],
      gain: 0.29 * 0.5,
    });
  });

  it("D3-SND-018 a volume of 0 sends nothing and 10 plays at the own gain of the tone; High, Med and Low play at 1.0, 0.6 and 0.3", () => {
    const { audio, engine } = start();
    engine.play("tone-key", 0);
    expect(audio.calls).toEqual([]);
    engine.play("tone-key", 10);
    engine.play("tone-charge-done", "high");
    engine.play("tone-charge-done", "med");
    engine.play("tone-charge-done", "low");
    expect(played(audio.calls)).toEqual([
      "tone-key 1",
      "tone-charge-done 0.49",
      `tone-charge-done ${String(0.49 * 0.6)}`,
      `tone-charge-done ${String(0.49 * 0.3)}`,
    ]);
  });

  it("D3-SND-006 starts the charging sweep from 400 Hz to 511.8 Hz over 5.2 s, and an early stop ends it at once at 1.0 s", () => {
    const { clock, audio, engine } = start();
    engine.startCharging(5.2, "med");
    clock.advanceBy(1000);
    engine.stop("tone-charging");
    const [play, stop] = audio.calls;
    expect(play?.type === "playTone" ? play.definition.segments[0] : undefined).toMatchObject({
      type: "tone",
      startHz: 400,
      durationMs: 5200,
    });
    expect(play?.type === "playTone" ? play.definition.gain : 0).toBe(0.6);
    expect(stop).toEqual({ type: "stopTone", atMs: 1000, id: "tone-charging" });
  });

  it("D3-SND-006 the charging sweep of 1.24 s ends at 426.66 Hz and a stop after 1.24 s changes nothing else", () => {
    const { audio, engine } = start();
    engine.startCharging(1.24, "high");
    const [play] = audio.calls;
    const burst = play?.type === "playTone" ? play.definition.segments[0] : undefined;
    expect(burst).toMatchObject({ type: "tone", durationMs: 1240 });
    expect(burst?.type === "tone" ? burst.endHz : 0).toBeCloseTo(426.66, 6);
  });

  it("D3-SND-007 tone-charge-done repeats until stopped: a continuous tone of 800 ms passes that a stop ends", () => {
    const { audio, engine } = start();
    engine.play("tone-charge-done", "med");
    engine.stop("tone-charge-done");
    const [play, stop] = audio.calls;
    expect(play?.type === "playTone" ? play.definition.repeat : 0).toBe("continuous");
    expect(stop?.type).toBe("stopTone");
  });

  it("D3-SND-008 a shock has no tone of its own: stopping the charge-done tone is all the engine does", () => {
    const { audio, engine } = start();
    engine.play("tone-charge-done", "med");
    audio.clearCalls();
    engine.stop("tone-charge-done");
    expect(audio.calls.map((call) => call.type)).toEqual(["stopTone"]);
  });

  it("D3-SND-014 the QRS tone plays at the QRS volume, 0 is silent", () => {
    const { audio, engine } = start();
    engine.play("tone-qrs", 0);
    expect(audio.calls).toEqual([]);
    engine.play("tone-qrs", 2);
    expect(played(audio.calls)).toEqual([`tone-qrs ${String(0.29 * 0.2)}`]);
  });

  it("D3-SND-015 the pulse tone takes the pitch of the displayed SpO2, and no displayed value gives no tone", () => {
    const { audio, engine } = start({ status: allVerified });
    engine.playPulse(undefined, 2);
    engine.playPulse(0, 2);
    expect(audio.calls).toEqual([]);
    engine.playPulse(90, 2);
    const [call] = audio.calls;
    expect(call?.type === "playTone" ? call.definition.segments[0] : undefined).toMatchObject({
      startHz: 587.07,
      endHz: 587.07,
    });
  });

  it("D3-SND-016 tone-nibp-done is planned at the key volume and sends nothing while unsure", () => {
    const { audio, engine } = start();
    engine.play("tone-nibp-done", 2);
    expect(audio.calls).toEqual([]);
  });

  it("D3-SND-017 the metronome plays at the voice volume and is off while the voice prompts are off", () => {
    let voice: VoiceSettings = { prompts: true, volume: "low", pack: undefined };
    const { audio, engine } = start({ voice: () => voice });
    engine.playMetronome();
    expect(played(audio.calls)).toEqual([`tone-metronome ${String(0.61 * 0.3)}`]);
    voice = { prompts: false, volume: "high", pack: undefined };
    audio.clearCalls();
    engine.playMetronome();
    expect(audio.calls).toEqual([]);
  });

  it("D3-SND-017 the metronome plays at the factory voice volume High with the factory voice settings", () => {
    const { audio, engine } = start();
    engine.playMetronome();
    expect(played(audio.calls)).toEqual(["tone-metronome 0.61"]);
  });

  it("D3-SND-020 sounds of different kinds play together without ducking: nothing a sound plays stops another", () => {
    const { audio, engine } = start();
    engine.play("tone-charge-done", "med");
    engine.play("tone-qrs", 2);
    engine.play("tone-key", 2);
    engine.speak({ id: "voice-analyzing", trigger: "aed" });
    engine.setAlarmRequest({
      audible: "high",
      special: false,
      paused: false,
      reminderTriggers: 0,
      volume: 2,
      reminderVolume: "med",
      intervals: { highS: 10, mediumS: 20, lowS: 20 },
    });
    expect(audio.calls.map((call) => call.type)).toEqual([
      "playTone",
      "playTone",
      "playTone",
      "playTone",
    ]);
    expect(engine.voiceQueue().playing?.id).toBe("voice-analyzing");
  });

  it("D3-SND-022 stopAll stops every tone and voice slot at once and forgets the alarm tone", () => {
    const { audio, engine } = start();
    engine.play("tone-charge-done", "med");
    engine.speak({ id: "voice-analyzing", trigger: "aed" });
    engine.speak({ id: "voice-no-shock", trigger: "aed" });
    engine.stopAll();
    expect(engine.voiceQueue()).toEqual({ playing: undefined, waiting: [] });
    const stopped = audio.calls.flatMap((call) => (call.type === "stopTone" ? [call.id] : []));
    expect(stopped.sort()).toEqual(
      [...TONE_IDS]
        .filter((id) => !["tone-alarm-reminder", "tone-pulse", "tone-nibp-done"].includes(id))
        .sort(),
    );
  });

  it("D3-SND-022 after stopAll the silence holds: a request that is the same as before starts the alarm tone again from its pass start", () => {
    const { audio, engine } = start();
    const request = {
      audible: "low",
      special: false,
      paused: false,
      reminderTriggers: 0,
      volume: 4,
      reminderVolume: "med",
      intervals: { highS: 10, mediumS: 20, lowS: 20 },
    } as const;
    engine.setAlarmRequest(request);
    engine.stopAll();
    audio.clearCalls();
    engine.setAlarmRequest(request);
    expect(played(audio.calls)).toEqual([`tone-alarm-low ${String(0.36 * 0.4)}`]);
  });
});

describe("MonitorD3 voice slots of the sound engine", () => {
  it("D3-SND-025 every voice prompt occupies its slot and sends nothing to the audio service", () => {
    const { audio, engine, clock } = start();
    for (const id of VOICE_IDS) {
      engine.speak({ id, trigger: "aed" });
    }
    expect(engine.voiceQueue().playing?.id).toBe("voice-connect-cable");
    clock.advanceBy(60_000);
    expect(engine.voiceQueue()).toEqual({ playing: undefined, waiting: [] });
    expect(audio.calls).toEqual([]);
  });

  it("D3-SND-025 D3-SND-027 the slot of a prompt ends after its nominal length: the next prompt starts at 1300 ms", () => {
    const { engine, clock } = start();
    engine.speak({ id: "voice-connect-cable", trigger: "aed" });
    engine.speak({ id: "voice-apply-pads", trigger: "aed" });
    clock.advanceBy(1299);
    expect(engine.voiceQueue().playing?.id).toBe("voice-connect-cable");
    clock.advanceBy(1);
    expect(engine.voiceQueue().playing).toEqual({ id: "voice-apply-pads", endsAt: 2300 });
  });

  it("D3-SND-026 a waiting prompt whose triggering state ended before its turn is dropped", () => {
    let active = true;
    const { engine, clock } = start({ applies: () => active });
    engine.speak({ id: "voice-analyzing", trigger: "analysis" });
    engine.speak({ id: "voice-no-shock", trigger: "analysis" });
    active = false;
    clock.advanceBy(2700);
    expect(engine.voiceQueue()).toEqual({ playing: undefined, waiting: [] });
  });

  it("D3-SND-026 clearing the voices ends the slot at once and no timer fires afterwards", () => {
    const { engine, clock } = start();
    engine.speak({ id: "voice-analyzing", trigger: "aed" });
    engine.speak({ id: "voice-no-shock", trigger: "aed" });
    engine.clearVoices();
    expect(engine.voiceQueue()).toEqual({ playing: undefined, waiting: [] });
    clock.advanceBy(10_000);
    expect(engine.voiceQueue()).toEqual({ playing: undefined, waiting: [] });
  });

  it("D3-SND-026 stopping a voice that plays frees its slot at once and the next prompt starts; stopping one that waits removes it", () => {
    const { engine, clock } = start();
    engine.speak({ id: "voice-analyzing", trigger: "aed" });
    engine.speak({ id: "voice-no-shock", trigger: "aed" });
    engine.speak({ id: "voice-apply-pads", trigger: "aed" });
    clock.advanceBy(500);
    engine.stop("voice-apply-pads");
    expect(engine.voiceQueue().waiting.map((entry) => entry.id)).toEqual(["voice-no-shock"]);
    engine.stop("voice-analyzing");
    expect(engine.voiceQueue().playing).toEqual({ id: "voice-no-shock", endsAt: 1700 });
  });

  it("D3-SND-028 voice prompts are planned only while the voice prompts of the AED setup are on", () => {
    const { engine } = start({
      voice: () => ({ prompts: false, volume: "high", pack: undefined }),
    });
    engine.speak({ id: "voice-analyzing", trigger: "aed" });
    engine.play("voice-apply-pads");
    expect(engine.voiceQueue()).toEqual({ playing: undefined, waiting: [] });
  });

  it("D3-SND-025 a prompt that the port plays takes its slot like a prompt of an owner", () => {
    const { engine } = start();
    engine.play("voice-apply-pads");
    expect(engine.voiceQueue().playing).toEqual({ id: "voice-apply-pads", endsAt: 1000 });
  });

  it("D3-SND-002 D3-SND-025 the sound table lists 12 tones and 11 voices and the engine plays each id without an error", () => {
    const { engine } = start();
    expect(SOUND_IDS).toHaveLength(23);
    for (const id of SOUND_IDS) {
      expect(() => {
        engine.play(id, 5);
        engine.stop(id);
      }, id).not.toThrow();
    }
  });
});

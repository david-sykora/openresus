import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall, FakeClock, RecordingAudioService } from "@openresus/device-sdk";

import { createSoundEngine } from "./tone-engine.js";
import { TONES, TONE_IDS } from "./tone-table.js";

import type { SoundStatus } from "./sound-status.js";
import type { SoundEngine } from "./tone-engine.js";
import type { ToneId } from "./tone-table.js";

/** An engine on a fake clock and a recording audio service. */
interface Rig {
  readonly clock: FakeClock;
  readonly audio: RecordingAudioService;
  readonly engine: SoundEngine;
}

function allVerified(): SoundStatus {
  return "verified";
}

function rig(status?: (id: ToneId) => SoundStatus): Rig {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const engine = createSoundEngine({ audio, clock, ...(status === undefined ? {} : { status }) });
  return { clock, audio, engine };
}

/** The tones played, as `id gain` text, in order. */
function played(calls: readonly AudioCall[]): readonly string[] {
  return calls.flatMap((call) =>
    call.type === "playTone" ? [`${call.definition.id} ${String(call.definition.gain)}`] : [],
  );
}

const rigs: Rig[] = [];
afterEach(() => {
  for (const entry of rigs.splice(0)) {
    entry.engine.stopAll();
  }
});

function start(status?: (id: ToneId) => SoundStatus): Rig {
  const entry = rig(status);
  rigs.push(entry);
  return entry;
}

describe("MonitorB8 sound engine", () => {
  it("B8-SND-002 only the four verified tones reach the recording audio service, an unsure tone sends nothing", () => {
    const { audio, engine } = start();
    for (const id of TONE_IDS) {
      engine.handle({ type: "playTone", id, gain: 1 });
    }
    expect(
      audio.calls.map((call) => (call.type === "playTone" ? call.definition.id : "?")),
    ).toEqual(["tone-alarm-high", "tone-alarm-medium", "tone-alarm-low", "tone-nibp-done"]);
  });

  it("B8-SND-002 a tone that is planned but unsure is stopped with nothing sent either", () => {
    const { audio, engine } = start();
    engine.handle({ type: "playTone", id: "tone-startup", gain: 1 });
    engine.handle({ type: "stopTone", id: "tone-startup" });
    expect(audio.calls).toEqual([]);
    engine.handle({ type: "stopTone", id: "tone-alarm-high" });
    expect(audio.calls.map((call) => call.type)).toEqual(["stopTone"]);
  });

  it("B8-SND-001 B8-SND-019 plays the table tone at the volume gain times its own gain, with the exact definition", () => {
    const { audio, engine } = start(allVerified);
    engine.handle({ type: "playTone", id: "tone-nibp-done", gain: 0.5 });
    engine.handle({ type: "playTone", id: "tone-alarm-low", gain: 0.3 });
    const [first, second] = audio.calls;
    expect(first).toMatchObject({
      type: "playTone",
      definition: { ...TONES["tone-nibp-done"], gain: 0.055 },
    });
    expect(second).toMatchObject({
      type: "playTone",
      definition: { ...TONES["tone-alarm-low"], gain: 0.3 },
    });
  });

  it("B8-SND-019 a gain of 0 is silent: nothing is sent", () => {
    const { audio, engine } = start(allVerified);
    engine.handle({ type: "playTone", id: "tone-touch", gain: 0 });
    expect(audio.calls).toEqual([]);
  });

  it("B8-SND-021 tones of different kinds mix without ducking: playing one does not stop another", () => {
    const { audio, engine } = start(allVerified);
    engine.handle({ type: "playTone", id: "tone-alarm-high", gain: 1 });
    engine.handle({ type: "playTone", id: "tone-beat", gain: 1 });
    engine.handle({ type: "playTone", id: "tone-nibp-done", gain: 1 });
    engine.handle({ type: "playTone", id: "tone-touch", gain: 1 });
    expect(audio.calls.every((call) => call.type === "playTone")).toBe(true);
    expect(audio.calls).toHaveLength(4);
  });

  it("B8-SND-017 B8-SND-018 stopAllTones stops every audible tone and alarm preview at once and forgets the alarm tones", () => {
    const { audio, engine } = start();
    engine.setAlarmTones({
      highest: "high",
      paused: false,
      lowOnsets: 0,
      lowToneRepeat: "once",
      reminderTriggers: 0,
      volumeHighMedium: 7,
      volumeLow: 7,
      reminderVolume: 5,
    });
    audio.clearCalls();
    engine.handle({ type: "stopAllTones" });
    expect(audio.calls.map((call) => (call.type === "stopTone" ? call.id : "?")).sort()).toEqual([
      "tone-alarm-high",
      "tone-alarm-low",
      "tone-alarm-low-preview",
      "tone-alarm-medium",
      "tone-alarm-medium-preview",
      "tone-nibp-done",
    ]);
  });

  it("B8-SND-010 B8-SND-012 plays the beat tone at the beat volume, with the pulse pitch only for the variable beat tone", () => {
    const { audio, engine } = start(allVerified);
    engine.playBeat({ volume: 5, spo2: 90, variablePitch: false });
    engine.playBeat({ volume: 5, spo2: 90, variablePitch: true });
    engine.playBeat({ volume: 5, spo2: undefined, variablePitch: true });
    const hertz = audio.calls.map((call) =>
      call.type === "playTone" && call.definition.segments[0]?.type === "tone"
        ? call.definition.segments[0].startHz
        : 0,
    );
    expect(hertz).toEqual([1000, 880, 1000]);
    expect(played(audio.calls)).toEqual(["tone-beat 0.5", "tone-beat 0.5", "tone-beat 0.5"]);
  });

  it("B8-SND-010 B8-SND-011 volume 0 makes the beat and the pulse tone silent, and a pulse without a displayed SpO2 plays nothing", () => {
    const { audio, engine } = start(allVerified);
    engine.playBeat({ volume: 0, spo2: 90, variablePitch: false });
    engine.playPulse(0, 90);
    engine.playPulse(5, undefined);
    expect(audio.calls).toEqual([]);
    engine.playPulse(10, 90);
    expect(played(audio.calls)).toEqual(["tone-pulse 1"]);
  });

  it("B8-SND-011 the pulse tone takes the pitch of the saturation at the boundaries 49, 50 and 100", () => {
    const { audio, engine } = start(allVerified);
    for (const spo2 of [49, 50, 100]) {
      engine.playPulse(10, spo2);
    }
    const hertz = audio.calls.map((call) =>
      call.type === "playTone" && call.definition.segments[0]?.type === "tone"
        ? call.definition.segments[0].startHz
        : 0,
    );
    expect(hertz).toEqual([400, 400, 1000]);
  });

  it("B8-SND-013 plays tone-nibp-done at the completed volume, 0 is silent", () => {
    const { audio, engine } = start();
    engine.playNibpDone(0);
    expect(audio.calls).toEqual([]);
    engine.playNibpDone(10);
    engine.playNibpDone(3);
    expect(played(audio.calls)).toEqual(["tone-nibp-done 0.11", "tone-nibp-done 0.033"]);
  });

  it("B8-SND-014 OQ-1423 the volume preview plays the matching tone once at the new value, each change restarting it, the alarm preview as one pass under its own ID", () => {
    const { audio, engine } = start();
    engine.previewVolume("nibpDone", 4);
    engine.previewVolume("nibpDone", 5);
    engine.previewVolume("alarmHighMedium", 6);
    engine.previewVolume("alarmLow", 7);
    engine.previewVolume("beat", 8);
    const calls = audio.calls.flatMap((call) =>
      call.type === "playTone" ? [call.definition] : [],
    );
    expect(calls.map((tone) => [tone.id, tone.repeat])).toEqual([
      ["tone-nibp-done", 1],
      ["tone-nibp-done", 1],
      ["tone-alarm-medium-preview", 1],
      ["tone-alarm-low-preview", 1],
    ]);
    expect(calls.map((tone) => Number((tone.gain ?? 0).toFixed(3)))).toEqual([
      0.044, 0.055, 0.6, 0.7,
    ]);
  });

  it("B8-SND-023 the engine plays into a locked service and leaves the unlock to the host", () => {
    const { audio, engine } = start();
    expect(audio.isUnlocked).toBe(false);
    engine.handle({ type: "playTone", id: "tone-alarm-low", gain: 1 });
    expect(audio.isUnlocked).toBe(false);
    expect(audio.calls.map((call) => call.type)).toEqual(["playTone"]);
  });
});

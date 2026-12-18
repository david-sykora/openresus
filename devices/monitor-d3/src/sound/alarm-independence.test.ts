import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall, FakeClock, RecordingAudioService } from "@openresus/device-sdk";

import { createSoundEngine } from "./sound-engine.js";

import type { AlarmToneRequest } from "./alarm-tone-request.js";
import type { SoundEngine } from "./sound-engine.js";

interface Rig {
  readonly clock: FakeClock;
  readonly audio: RecordingAudioService;
  readonly engine: SoundEngine;
}

const engines: SoundEngine[] = [];

afterEach(() => {
  engines.splice(0).forEach((engine) => {
    engine.stopAll();
  });
});

function start(): Rig {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const engine = createSoundEngine({ audio, clock, status: () => "verified" });
  engines.push(engine);
  return { clock, audio, engine };
}

const HIGH_ALARM: AlarmToneRequest = {
  audible: "high",
  special: false,
  paused: false,
  reminderTriggers: 0,
  volume: 6,
  reminderVolume: "med",
  intervals: { highS: 10, mediumS: 20, lowS: 20 },
};

const NO_ALARM: AlarmToneRequest = { ...HIGH_ALARM, audible: "none" };

function toneIds(calls: readonly AudioCall[], type: "playTone" | "stopTone"): readonly string[] {
  return calls.flatMap((call) => {
    if (call.type === "playTone" && type === "playTone") {
      return [call.definition.id];
    }
    return call.type === "stopTone" && type === "stopTone" ? [call.id] : [];
  });
}

describe("MonitorD3 alarm tones and the other sounds (D3-ALM-214)", () => {
  it("D3-ALM-214 D3-SND-020 an alarm tone neither stops nor delays the charge tones, the metronome, the key tone and a voice slot, and they neither stop nor delay it", () => {
    const { clock, audio, engine } = start();
    engine.setAlarmRequest(HIGH_ALARM);
    expect(toneIds(audio.calls, "playTone")).toEqual(["tone-alarm-high"]);
    clock.advanceBy(2500);
    audio.clearCalls();
    engine.startCharging(5, "med");
    engine.playMetronome();
    engine.play("tone-key", 2);
    engine.speak({ id: "voice-analyzing", trigger: "aed" });
    expect(toneIds(audio.calls, "playTone")).toEqual(
      expect.arrayContaining(["tone-charging", "tone-metronome", "tone-key"]),
    );
    expect(audio.calls.every((call) => call.atMs === 2500)).toBe(true);
    expect(toneIds(audio.calls, "stopTone")).toEqual([]);
    expect(engine.voiceQueue().playing?.id).toBe("voice-analyzing");
  });

  it("D3-ALM-214 stopping the charge tone or a voice leaves the alarm tone, and stopping the alarm tone leaves the charge and the metronome", () => {
    const { audio, engine } = start();
    engine.setAlarmRequest(HIGH_ALARM);
    engine.startCharging(5, "med");
    engine.playMetronome();
    audio.clearCalls();
    engine.stop("tone-charging");
    expect(toneIds(audio.calls, "stopTone")).toEqual(["tone-charging"]);
    audio.clearCalls();
    engine.setAlarmRequest(NO_ALARM);
    expect(toneIds(audio.calls, "stopTone")).toEqual(["tone-alarm-high"]);
    engine.setAlarmRequest(HIGH_ALARM);
    expect(toneIds(audio.calls, "playTone")).toContain("tone-alarm-high");
    expect(toneIds(audio.calls, "stopTone")).not.toContain("tone-metronome");
  });

  it("D3-ALM-214 a key tone played while an alarm tone sounds starts at once and does not restart the alarm tone", () => {
    const { audio, engine } = start();
    engine.setAlarmRequest(HIGH_ALARM);
    audio.clearCalls();
    engine.play("tone-key", 2);
    engine.setAlarmRequest({ ...HIGH_ALARM });
    expect(toneIds(audio.calls, "playTone")).toEqual(["tone-key"]);
    expect(toneIds(audio.calls, "stopTone")).toEqual([]);
  });
});

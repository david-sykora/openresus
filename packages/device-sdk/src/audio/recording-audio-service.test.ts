import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { createRecordingAudioService } from "./recording-audio-service.js";

import type { ToneDefinition } from "./audio-types.js";

const BEEP: ToneDefinition = {
  id: "beep",
  segments: [{ type: "tone", startHz: 1000, endHz: 1000, durationMs: 100 }],
  repeat: 1,
};

describe("recording audio service", () => {
  it("L15-SND-007 records every call with the clock time at which it was made", async () => {
    const clock = createFakeClock(0);
    const audio = createRecordingAudioService(clock);
    clock.advanceBy(10);
    await audio.unlock();
    clock.advanceBy(20);
    audio.playTone(BEEP);
    clock.advanceBy(30);
    audio.stopTone("beep");
    clock.advanceBy(40);
    await audio.playSample("a.mp3", { id: "a", loop: true });
    clock.advanceBy(50);
    audio.stopSample("a");
    clock.advanceBy(60);
    audio.setVolume(0.5);
    expect(audio.calls).toEqual([
      { type: "unlock", atMs: 10 },
      { type: "playTone", atMs: 30, definition: BEEP },
      { type: "stopTone", atMs: 60, id: "beep" },
      { type: "playSample", atMs: 100, url: "a.mp3", options: { id: "a", loop: true } },
      { type: "stopSample", atMs: 150, id: "a" },
      { type: "setVolume", atMs: 210, volume: 0.5 },
    ]);
  });

  it("is locked until unlock() is called", async () => {
    const audio = createRecordingAudioService(createFakeClock(0));
    expect(audio.isUnlocked).toBe(false);
    await audio.unlock();
    expect(audio.isUnlocked).toBe(true);
  });

  it("keeps the last volume and starts at 1", () => {
    const audio = createRecordingAudioService(createFakeClock(0));
    expect(audio.volume).toBe(1);
    audio.setVolume(0.25);
    expect(audio.volume).toBe(0.25);
  });

  it("returns a snapshot of the calls that later calls do not change", () => {
    const audio = createRecordingAudioService(createFakeClock(0));
    audio.stopTone("a");
    const snapshot = audio.calls;
    audio.stopTone("b");
    expect(snapshot).toHaveLength(1);
    expect(audio.calls).toHaveLength(2);
  });

  it("forgets the calls on clearCalls()", () => {
    const audio = createRecordingAudioService(createFakeClock(0));
    audio.stopTone("a");
    audio.clearCalls();
    expect(audio.calls).toEqual([]);
  });

  it("validates like the real service and records nothing for an invalid call", async () => {
    const audio = createRecordingAudioService(createFakeClock(0));
    expect(() => {
      audio.playTone({ ...BEEP, repeat: 0 });
    }).toThrow(expect.objectContaining({ code: "INVALID_TONE" }));
    expect(() => {
      audio.setVolume(2);
    }).toThrow(expect.objectContaining({ code: "INVALID_VOLUME" }));
    await expect(audio.playSample("a.mp3", { id: "" })).rejects.toMatchObject({
      code: "INVALID_SAMPLE_OPTIONS",
    });
    expect(audio.calls).toEqual([]);
    expect(audio.volume).toBe(1);
  });
});

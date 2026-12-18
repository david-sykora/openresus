import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import { VOICE_IDS } from "./voice-files.js";
import {
  SILENT_VOICE,
  dropAedVoices,
  dropQueuedVoices,
  finishVoice,
  mayPlayVoice,
  nextDueAt,
  scheduleVoice,
  startVoice,
  takeDueVoices,
} from "./voice-queue.js";
import { VOICE_LENGTHS_MS, isAedPrompt } from "./voice-table.js";

describe("voice queue", () => {
  it("C3-SND-011 C3-AED-086 OQ-802 drops the queued AED prompts and keeps the playing prompt", () => {
    let state = scheduleVoice(SILENT_VOICE, "voice-perform-cpr", 4600);
    state = scheduleVoice(state, "voice-assess-heart-rhythm", 5000);
    const playing = startVoice(state, "voice-press-analyse").state;
    const dropped = dropQueuedVoices(playing);
    expect(dropped.queue.map((entry) => entry.id)).toEqual(["voice-assess-heart-rhythm"]);
    expect(dropped.playing).toBe("voice-press-analyse");
  });

  it("SN01 queues a prompt for later and orders the queue by due time, equal times by arrival", () => {
    let state = scheduleVoice(SILENT_VOICE, "voice-perform-cpr", 4600);
    state = scheduleVoice(state, "voice-shock-performed", 500);
    state = scheduleVoice(state, "voice-deliver-shock", 500);
    expect(state.queue.map((entry) => entry.id)).toEqual([
      "voice-shock-performed",
      "voice-deliver-shock",
      "voice-perform-cpr",
    ]);
    expect(nextDueAt(state)).toBe(500);
    expect(nextDueAt(SILENT_VOICE)).toBeUndefined();
  });

  it("SN02 takes the prompts that are due off the queue in due order and keeps the later ones", () => {
    let state = scheduleVoice(SILENT_VOICE, "voice-perform-cpr", 4600);
    state = scheduleVoice(state, "voice-shock-performed", 500);
    const first = takeDueVoices(state, 499);
    expect(first.due).toEqual([]);
    const second = takeDueVoices(state, 500);
    expect(second.due).toEqual(["voice-shock-performed"]);
    expect(second.state.queue).toHaveLength(1);
    expect(takeDueVoices(second.state, 9999).due).toEqual(["voice-perform-cpr"]);
  });

  it("SN02 stops a playing prompt at once when a new prompt starts (C3-SND-012, OQ-778)", () => {
    const first = startVoice(SILENT_VOICE, "voice-press-analyse");
    expect(first).toMatchObject({ starts: true, stopped: undefined });
    const second = startVoice(first.state, "voice-do-not-touch-analysing");
    expect(second).toMatchObject({ starts: true, stopped: "voice-press-analyse" });
    expect(second.state.playing).toBe("voice-do-not-touch-analysing");
  });

  it("SN04 does not restart the prompt that plays", () => {
    const first = startVoice(SILENT_VOICE, "voice-press-analyse");
    const again = startVoice(first.state, "voice-press-analyse");
    expect(again).toMatchObject({ starts: false, stopped: undefined });
    expect(again.state).toBe(first.state);
  });

  it("SN05 ends the prompt when its length has passed", () => {
    const playing = startVoice(SILENT_VOICE, "voice-perform-cpr").state;
    expect(finishVoice(playing).playing).toBeUndefined();
    expect(VOICE_LENGTHS_MS["voice-perform-cpr"]).toBe(1820);
  });

  it("SN06 drops the queued AED prompts and stops a playing one when AED mode is left", () => {
    let state = startVoice(SILENT_VOICE, "voice-deliver-shock").state;
    state = scheduleVoice(state, "voice-perform-cpr", 100);
    state = scheduleVoice(state, "voice-assess-heart-rhythm", 200);
    const dropped = dropAedVoices(state);
    expect(dropped.stopped).toBe("voice-deliver-shock");
    expect(dropped.state.playing).toBeUndefined();
    expect(dropped.state.queue.map((entry) => entry.id)).toEqual(["voice-assess-heart-rhythm"]);
  });

  it("SN06 keeps the manual-mode reminder that plays when AED mode is left", () => {
    const state = startVoice(SILENT_VOICE, "voice-assess-heart-rhythm").state;
    const dropped = dropAedVoices(state);
    expect(dropped.stopped).toBeUndefined();
    expect(dropped.state.playing).toBe("voice-assess-heart-rhythm");
  });

  it("SN03 plays an AED prompt only while the AED prompts are on and the volume is not Off (C3-SND-011)", () => {
    expect(mayPlayVoice("voice-press-analyse", { aedPrompts: true, volume: 10 })).toBe(true);
    expect(mayPlayVoice("voice-press-analyse", { aedPrompts: false, volume: 10 })).toBe(false);
    expect(mayPlayVoice("voice-press-analyse", { aedPrompts: true, volume: "off" })).toBe(false);
  });

  it("SN03 plays the manual-mode reminder regardless of the AED prompts, at the voice volume (C3-SND-011)", () => {
    expect(mayPlayVoice("voice-assess-heart-rhythm", { aedPrompts: false, volume: 7 })).toBe(true);
    expect(mayPlayVoice("voice-assess-heart-rhythm", { aedPrompts: false, volume: "off" })).toBe(
      false,
    );
  });

  it("C3-SND-021 knows the length of every prompt of the voice table", () => {
    for (const id of VOICE_IDS) {
      expect(entryOf(VOICE_LENGTHS_MS, id)).toBeGreaterThan(0);
      expect(isAedPrompt(id)).toBe(id !== "voice-assess-heart-rhythm");
    }
  });
});

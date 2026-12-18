import { describe, expect, it } from "vitest";

import { EMPTY_VOICE_QUEUE, advanceVoices, enqueueVoice, voiceEdgeOf } from "./voice-queue.js";

import type { VoiceQueueState, VoiceRequest } from "./voice-queue.js";
import type { VoiceId } from "./voice-table.js";

const ALWAYS = (): boolean => true;

const request = (id: VoiceId, trigger = "aed"): VoiceRequest => ({ id, trigger });

/** The queue after a series of triggers at one time. */
function queued(requests: readonly VoiceRequest[], now = 0): VoiceQueueState {
  return requests.reduce<VoiceQueueState>(
    (state, entry) => enqueueVoice(state, entry, now).state,
    EMPTY_VOICE_QUEUE,
  );
}

describe("MonitorD3 voice queue", () => {
  it("D3-SND-026 a prompt triggered in an empty queue starts at once and occupies its slot", () => {
    const step = enqueueVoice(EMPTY_VOICE_QUEUE, request("voice-apply-pads"), 500);
    expect(step.started).toEqual([{ id: "voice-apply-pads", at: 500 }]);
    expect(step.state.playing).toEqual({ id: "voice-apply-pads", endsAt: 1500 });
    expect(voiceEdgeOf(step.state)).toBe(1500);
    expect(voiceEdgeOf(EMPTY_VOICE_QUEUE)).toBeUndefined();
  });

  it("D3-SND-026 D3-SND-027 prompts triggered while a slot is occupied wait and start one after the other in the order of their triggers", () => {
    const state = queued([
      request("voice-analyzing"),
      request("voice-shock-advised"),
      request("voice-press-shock"),
    ]);
    expect(state.playing).toEqual({ id: "voice-analyzing", endsAt: 2700 });
    expect(state.waiting.map((entry) => entry.id)).toEqual([
      "voice-shock-advised",
      "voice-press-shock",
    ]);
    const first = advanceVoices(state, 2700, ALWAYS);
    expect(first.started).toEqual([{ id: "voice-shock-advised", at: 2700 }]);
    expect(first.state.playing).toEqual({ id: "voice-shock-advised", endsAt: 4400 });
    const second = advanceVoices(first.state, 4400, ALWAYS);
    expect(second.started).toEqual([{ id: "voice-press-shock", at: 4400 }]);
    const last = advanceVoices(second.state, 7000, ALWAYS);
    expect(last.state).toEqual(EMPTY_VOICE_QUEUE);
    expect(last.started).toEqual([]);
  });

  it("D3-SND-026 the slot does not end one millisecond early: nothing starts at 2699 ms, the next prompt at 2700 ms", () => {
    const state = queued([request("voice-analyzing"), request("voice-no-shock")]);
    expect(advanceVoices(state, 2699, ALWAYS)).toEqual({ state, started: [] });
    expect(advanceVoices(state, 2700, ALWAYS).started).toEqual([
      { id: "voice-no-shock", at: 2700 },
    ]);
  });

  it("D3-SND-026 a late advance starts the chained prompts at the moment their slots began, not at the late time", () => {
    const state = queued([
      request("voice-shock-delivered"),
      request("voice-no-shock"),
      request("voice-apply-pads"),
    ]);
    const step = advanceVoices(state, 5000, ALWAYS);
    expect(step.started).toEqual([
      { id: "voice-no-shock", at: 900 },
      { id: "voice-apply-pads", at: 2100 },
    ]);
    expect(step.state).toEqual(EMPTY_VOICE_QUEUE);
  });

  it("D3-SND-026 a waiting prompt whose triggering state has ended is dropped and the next one starts", () => {
    const state = queued([
      request("voice-analyzing", "analysis"),
      request("voice-no-shock", "analysis"),
      request("voice-paused-cpr", "cpr"),
    ]);
    const step = advanceVoices(state, 2700, (trigger) => trigger === "cpr");
    expect(step.started).toEqual([{ id: "voice-paused-cpr", at: 2700 }]);
    expect(step.state.waiting).toEqual([]);
  });

  it("D3-SND-026 every waiting prompt dropped leaves an empty queue", () => {
    const state = queued([request("voice-analyzing"), request("voice-no-shock")]);
    const step = advanceVoices(state, 2700, () => false);
    expect(step).toEqual({ state: EMPTY_VOICE_QUEUE, started: [] });
  });

  it("D3-SND-027 each prompt keeps its slot of the nominal length: a slot of 3.4 s ends at 3400 ms", () => {
    const step = enqueueVoice(EMPTY_VOICE_QUEUE, request("voice-nsa-monitor"), 0);
    expect(voiceEdgeOf(step.state)).toBe(3400);
    expect(advanceVoices(step.state, 3399, ALWAYS).state.playing?.id).toBe("voice-nsa-monitor");
    expect(advanceVoices(step.state, 3400, ALWAYS).state.playing).toBeUndefined();
  });
});

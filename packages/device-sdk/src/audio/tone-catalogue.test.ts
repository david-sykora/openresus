import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { FakeAudioContext } from "./fake-audio-context.test-support.js";
import { tonePassDurationMs, toneTotalDurationMs } from "./tone-validation.js";
import { createWebAudioService } from "./web-audio-service.js";

import type { ToneDefinition } from "./audio-types.js";
import type { AudioContextFactory } from "./web-audio-types.js";

/**
 * The tones of docs/devices/monitor-l15/12-messages-and-sounds.md written as
 * definitions, to show that the model can express each of them. The values are
 * copied from that table; where it leaves a value open (OQ-164, partial gains)
 * the test uses a stand-in and checks only the shape.
 */
const CATALOGUE: readonly ToneDefinition[] = [
  {
    id: "tone-power-on",
    segments: [{ type: "tone", startHz: 1000, endHz: 1000, durationMs: 450 }],
    repeat: 1,
  },
  {
    id: "tone-charging",
    segments: [
      { type: "tone", startHz: 410, endHz: 710, durationMs: 2900 },
      { type: "tone", startHz: 710, endHz: 885, durationMs: 2800 },
    ],
    repeat: 1,
  },
  {
    id: "tone-charged",
    segments: [
      { type: "tone", startHz: 440, endHz: 440, durationMs: 280 },
      { type: "silence", durationMs: 240 },
    ],
    partials: [
      { frequencyHz: 880, gain: 1 },
      { frequencyHz: 2200, gain: 1 },
      { frequencyHz: 2641, gain: 1 },
    ],
    repeat: "continuous",
  },
  {
    id: "tone-alert",
    segments: [
      { type: "tone", startHz: 1000, endHz: 1000, durationMs: 100 },
      { type: "silence", durationMs: 100 },
      { type: "tone", startHz: 1000, endHz: 1000, durationMs: 100 },
      { type: "silence", durationMs: 140 },
    ],
    waveform: "square",
    repeat: 1,
  },
  {
    id: "tone-qrs",
    segments: [{ type: "tone", startHz: 1397, endHz: 1397, durationMs: 100 }],
    repeat: 1,
  },
  {
    id: "tone-spo2-pulse",
    segments: [{ type: "tone", startHz: 400, endHz: 1000, durationMs: 50 }],
    repeat: 1,
  },
  {
    id: "tone-priority1",
    segments: [
      { type: "tone", startHz: 440, endHz: 440, durationMs: 125 },
      { type: "silence", durationMs: 125 },
      { type: "tone", startHz: 880, endHz: 880, durationMs: 125 },
      { type: "silence", durationMs: 125 },
    ],
    repeat: "continuous",
  },
  {
    id: "tone-priority2",
    segments: [{ type: "tone", startHz: 698, endHz: 698, durationMs: 1000 }],
    repeat: "continuous",
  },
  {
    id: "tone-priority3",
    segments: [
      { type: "tone", startHz: 1046, endHz: 1046, durationMs: 100 },
      { type: "silence", durationMs: 150 },
      { type: "tone", startHz: 1046, endHz: 1046, durationMs: 100 },
      { type: "silence", durationMs: 150 },
      { type: "tone", startHz: 1046, endHz: 1046, durationMs: 100 },
      { type: "silence", durationMs: 200 },
    ],
    repeat: 1,
  },
  {
    id: "tone-apnea-onset",
    segments: [{ type: "tone", startHz: 1046, endHz: 1046, durationMs: 500 }],
    repeat: 1,
  },
];

function definitionOf(id: string): ToneDefinition {
  const definition = CATALOGUE.find((candidate) => candidate.id === id);
  if (definition === undefined) {
    throw new Error(`Unknown tone ${id}`);
  }
  return definition;
}

describe("tone model against the MonitorL15 tone table", () => {
  it.each(CATALOGUE.map((definition) => definition.id))(
    "expresses %s and the web service plays it",
    async (id) => {
      const clock = createFakeClock(0);
      const context = new FakeAudioContext(clock);
      const factory: AudioContextFactory = () => context;
      const service = createWebAudioService(factory, clock);
      await service.unlock();
      service.playTone(definitionOf(id));
      expect(context.oscillators.length).toBeGreaterThan(0);
    },
  );

  it("expresses the pulsed charged tone: 440 Hz with three partials, 0.28 s on, 0.24 s off, continuous", () => {
    const charged = definitionOf("tone-charged");
    expect(tonePassDurationMs(charged)).toBe(520);
    expect(toneTotalDurationMs(charged)).toBeUndefined();
    expect(charged.partials?.map((partial) => partial.frequencyHz)).toEqual([880, 2200, 2641]);
  });

  it("expresses the charge sweep: 410 Hz rising by about 100 Hz/s at first", () => {
    const [first] = definitionOf("tone-charging").segments;
    expect(first).toEqual({ type: "tone", startHz: 410, endHz: 710, durationMs: 2900 });
    expect((710 - 410) / 2.9).toBeCloseTo(103.4, 1);
  });

  it("expresses the alert tone as two 100 ms square bursts with a 100 ms gap and 140 ms of silence", () => {
    const alert = definitionOf("tone-alert");
    expect(alert.waveform).toBe("square");
    expect(tonePassDurationMs(alert)).toBe(440);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";

import { AudioError } from "./audio-error.js";
import { FakeAudioContext, FakeGainNode } from "./fake-audio-context.test-support.js";
import { createWebAudioService } from "./web-audio-service.js";
import { TONE_LOOKAHEAD_MS } from "./web-audio-tone-player.js";

import type { AudioService, ToneDefinition } from "./audio-types.js";
import type { AudioContextFactory, AudioNodeLike } from "./web-audio-types.js";

const ONE_SECOND_BYTES = new ArrayBuffer(8);

interface Fixture {
  readonly clock: FakeClock;
  readonly context: FakeAudioContext;
  readonly factory: ReturnType<typeof vi.fn<AudioContextFactory>>;
  readonly loadSample: ReturnType<typeof vi.fn<(url: string) => Promise<ArrayBuffer>>>;
  readonly service: AudioService;
}

function createFixture(): Fixture {
  const clock = createFakeClock(0);
  const context = new FakeAudioContext(clock);
  const factory = vi.fn<AudioContextFactory>(() => context);
  const loadSample = vi.fn<(url: string) => Promise<ArrayBuffer>>(() =>
    Promise.resolve(ONE_SECOND_BYTES),
  );
  const service = createWebAudioService(factory, clock, { loadSample });
  return { clock, context, factory, loadSample, service };
}

async function unlockedFixture(): Promise<Fixture> {
  const fixture = createFixture();
  await fixture.service.unlock();
  return fixture;
}

/** Waits for a promise that must reject with an `AudioError` and returns that error. */
async function rejectionOf(promise: Promise<unknown>): Promise<AudioError> {
  const failure: unknown = await promise.then(
    () => undefined,
    (error: unknown) => error,
  );
  if (!(failure instanceof AudioError)) {
    throw new Error("Expected the promise to reject with an AudioError");
  }
  return failure;
}

/** The gain value of a node that must be a fake gain node. */
function levelOf(node: AudioNodeLike | undefined): number {
  if (!(node instanceof FakeGainNode)) {
    throw new Error("Expected a gain node");
  }
  return node.gain.value;
}

const POWER_ON: ToneDefinition = {
  id: "tone-power-on",
  segments: [{ type: "tone", startHz: 1000, endHz: 1000, durationMs: 450 }],
  repeat: 1,
};

const CHARGED: ToneDefinition = {
  id: "tone-charged",
  segments: [
    { type: "tone", startHz: 440, endHz: 440, durationMs: 280 },
    { type: "silence", durationMs: 240 },
  ],
  partials: [
    { frequencyHz: 880, gain: 0.5 },
    { frequencyHz: 2200, gain: 0.25 },
    { frequencyHz: 2641, gain: 0.25 },
  ],
  repeat: "continuous",
};

const ALERT: ToneDefinition = {
  id: "tone-alert",
  segments: [
    { type: "tone", startHz: 1000, endHz: 1000, durationMs: 100 },
    { type: "silence", durationMs: 100 },
    { type: "tone", startHz: 1000, endHz: 1000, durationMs: 100 },
    { type: "silence", durationMs: 140 },
  ],
  waveform: "square",
  repeat: 2,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("web audio service unlock", () => {
  it("is locked until unlock() has run in a gesture", async () => {
    const { service, factory } = createFixture();
    expect(service.isUnlocked).toBe(false);
    expect(factory).not.toHaveBeenCalled();
    await service.unlock();
    expect(service.isUnlocked).toBe(true);
  });

  it("creates the audio context once and resumes it on every unlock", async () => {
    const { service, factory, context } = createFixture();
    await service.unlock();
    await service.unlock();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(context.resumeCount).toBe(2);
  });

  it("routes the master gain to the destination", async () => {
    const { context } = await unlockedFixture();
    const master = context.gains[0];
    expect(master?.connections).toEqual([context.destination]);
  });

  it("reports a failing audio context as CONTEXT_UNAVAILABLE with the reason", async () => {
    const cause = new Error("no audio");
    const service = createWebAudioService(() => {
      throw cause;
    }, createFakeClock(0));
    const failure = await rejectionOf(service.unlock());
    expect(failure.code).toBe("CONTEXT_UNAVAILABLE");
    expect(failure.message).toContain("no audio");
    expect(service.isUnlocked).toBe(false);
  });

  it("reports an audio context that cannot be resumed as CONTEXT_UNAVAILABLE", async () => {
    const { service, context } = createFixture();
    context.resume = (): Promise<void> => Promise.reject(new Error("blocked"));
    await expect(service.unlock()).rejects.toMatchObject({ code: "CONTEXT_UNAVAILABLE" });
    expect(service.isUnlocked).toBe(false);
  });

  it("ignores tones and samples while locked", async () => {
    const { service, context, loadSample } = createFixture();
    service.playTone(POWER_ON);
    await service.playSample("a.mp3", { id: "a" });
    service.stopTone("tone-power-on");
    service.stopSample("a");
    expect(context.oscillators).toHaveLength(0);
    expect(loadSample).not.toHaveBeenCalled();
  });
});

describe("web audio service tones asked for while locked", () => {
  it("L15-SND-007 starts a continuous tone asked for while locked once the service is unlocked", async () => {
    const { service, context } = createFixture();
    service.playTone(CHARGED);
    expect(context.oscillators).toHaveLength(0);
    await service.unlock();
    expect(context.oscillators).toHaveLength(4);
    expect(context.oscillators[0]?.frequency.events[0]?.value).toBe(440);
  });

  it("does not start a continuous tone that was stopped or replaced before the unlock", async () => {
    const { service, context } = createFixture();
    service.playTone(CHARGED);
    service.stopTone("tone-charged");
    service.playTone({ ...CHARGED, id: "tone-other" });
    service.playTone({ ...CHARGED, id: "tone-other", partials: [] });
    await service.unlock();
    expect(context.oscillators).toHaveLength(1);
  });

  it("does not start a finite tone of the past after the unlock", async () => {
    const { service, context } = createFixture();
    service.playTone(POWER_ON);
    await service.unlock();
    expect(context.oscillators).toHaveLength(0);
  });

  it("starts the waiting tone once, also after a second unlock", async () => {
    const { service, context } = createFixture();
    service.playTone(CHARGED);
    await service.unlock();
    await service.unlock();
    expect(context.oscillators).toHaveLength(4);
  });

  it("keeps the waiting tone when the unlock fails, and starts it with the next unlock", async () => {
    const { service, context } = createFixture();
    const resume = context.resume.bind(context);
    context.resume = (): Promise<void> => Promise.reject(new Error("blocked"));
    service.playTone(CHARGED);
    await expect(service.unlock()).rejects.toBeInstanceOf(AudioError);
    expect(context.oscillators).toHaveLength(0);
    context.resume = resume;
    await service.unlock();
    expect(context.oscillators).toHaveLength(4);
  });
});

describe("web audio service tones", () => {
  it("L15-SND-007 schedules a single tone on the audio timeline from the clock time", async () => {
    const { service, context, clock } = await unlockedFixture();
    clock.advanceBy(2000);
    service.playTone(POWER_ON);
    const [oscillator] = context.oscillators;
    expect(context.oscillators).toHaveLength(1);
    expect(oscillator?.startedAt).toBe(2);
    expect(oscillator?.stoppedAt).toBe(2.45);
    expect(oscillator?.frequency.events).toEqual([{ kind: "set", value: 1000, time: 2 }]);
    expect(oscillator?.type).toBe("sine");
  });

  it("L15-SND-007 ends a finite tone at its total duration and frees its timers", async () => {
    const { service, context, clock } = await unlockedFixture();
    service.playTone(POWER_ON);
    const toneGain = context.gains[1];
    clock.advanceBy(449);
    expect(toneGain?.disconnectCount).toBe(0);
    clock.advanceBy(1);
    expect(toneGain?.disconnectCount).toBe(1);
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("sweeps linearly from the start to the end frequency of a burst", async () => {
    const { service, context } = await unlockedFixture();
    service.playTone({
      id: "sweep",
      segments: [{ type: "tone", startHz: 410, endHz: 710, durationMs: 2900 }],
      repeat: 1,
    });
    expect(context.oscillators[0]?.frequency.events).toEqual([
      { kind: "set", value: 410, time: 0 },
      { kind: "ramp", value: 710, time: 2.9 },
    ]);
  });

  it("starts every burst of a pass at the sum of the earlier segments", async () => {
    const { service, context } = await unlockedFixture();
    service.playTone(ALERT);
    const [first, second] = context.oscillators;
    expect([first?.startedAt, first?.stoppedAt]).toEqual([0, 0.1]);
    expect(second?.startedAt).toBeCloseTo(0.2);
    expect(second?.stoppedAt).toBeCloseTo(0.3);
    expect(first?.type).toBe("square");
  });

  it("repeats a pass the given number of times, one pass every pass length", async () => {
    const { service, context, clock } = await unlockedFixture();
    service.playTone(ALERT);
    expect(context.oscillators).toHaveLength(2);
    clock.advanceBy(440 - TONE_LOOKAHEAD_MS);
    expect(context.oscillators).toHaveLength(4);
    expect(context.oscillators[2]?.startedAt).toBeCloseTo(0.44);
    expect(context.oscillators[3]?.startedAt).toBeCloseTo(0.64);
    clock.advanceBy(10_000);
    expect(context.oscillators).toHaveLength(4);
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("L15-SND-007 plays a continuous tone gap-free by scheduling each pass before the previous ends", async () => {
    const { service, context, clock } = await unlockedFixture();
    service.playTone(CHARGED);
    expect(context.oscillators).toHaveLength(4);
    clock.advanceBy(520 - TONE_LOOKAHEAD_MS - 1);
    expect(context.oscillators).toHaveLength(4);
    clock.advanceBy(1);
    expect(context.oscillators).toHaveLength(8);
    expect(context.oscillators[4]?.startedAt).toBeCloseTo(0.52);
    clock.advanceBy(520);
    expect(context.oscillators).toHaveLength(12);
    expect(context.oscillators[8]?.startedAt).toBeCloseTo(1.04);
  });

  it("adds partials at their own frequencies with gains relative to the fundamental", async () => {
    const { service, context } = await unlockedFixture();
    service.playTone(CHARGED);
    const frequencies = context.oscillators.map(
      (oscillator) => oscillator.frequency.events[0]?.value,
    );
    expect(frequencies).toEqual([440, 880, 2200, 2641]);
    const levels = context.oscillators.map((oscillator) => levelOf(oscillator.connections[0]));
    expect(levels).toEqual([1 / 2, 0.5 / 2, 0.25 / 2, 0.25 / 2]);
    expect(levels.reduce((sum, level) => sum + level, 0)).toBeCloseTo(1);
  });

  it("applies the tone gain to the whole tone", async () => {
    const { service, context } = await unlockedFixture();
    service.playTone({ ...POWER_ON, gain: 0.3 });
    expect(context.gains[1]?.gain.value).toBe(0.3);
  });

  it("stops a tone at once: no further pass, the tone gain is silenced and disconnected", async () => {
    const { service, context, clock } = await unlockedFixture();
    service.playTone(CHARGED);
    clock.advanceBy(100);
    service.stopTone("tone-charged");
    const toneGain = context.gains[1];
    expect(toneGain?.disconnectCount).toBe(1);
    expect(toneGain?.gain.events).toEqual([
      { kind: "cancel", value: undefined, time: 0.1 },
      { kind: "set", value: 0, time: 0.1 },
    ]);
    expect(clock.pendingTimerCount()).toBe(0);
    clock.advanceBy(5000);
    expect(context.oscillators).toHaveLength(4);
  });

  it("ignores stopTone for an unknown tone", async () => {
    const { service, clock } = await unlockedFixture();
    service.stopTone("nothing");
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("replaces a tone that is played again with the same id", async () => {
    const { service, context, clock } = await unlockedFixture();
    service.playTone(CHARGED);
    clock.advanceBy(50);
    service.playTone(CHARGED);
    expect(context.gains[1]?.disconnectCount).toBe(1);
    expect(context.oscillators.at(-1)?.startedAt).toBeCloseTo(0.05);
    expect(clock.pendingTimerCount()).toBe(1);
  });

  it("plays tones with different ids side by side", async () => {
    const { service, clock } = await unlockedFixture();
    service.playTone(CHARGED);
    service.playTone({ ...POWER_ON, id: "other" });
    expect(clock.pendingTimerCount()).toBe(2);
  });

  it("rejects an invalid tone", async () => {
    const { service } = await unlockedFixture();
    expect(() => {
      service.playTone({ ...POWER_ON, segments: [] });
    }).toThrow(AudioError);
  });

  it("can play a tone again after it has finished", async () => {
    const { service, context, clock } = await unlockedFixture();
    service.playTone(ALERT);
    clock.advanceBy(1000);
    expect(context.oscillators).toHaveLength(4);
    service.playTone(ALERT);
    clock.advanceBy(1000);
    expect(context.oscillators).toHaveLength(8);
  });
});

describe("web audio service volume", () => {
  it("applies a volume set before unlock when the context is created", async () => {
    const { service, context } = createFixture();
    service.setVolume(0.4);
    await service.unlock();
    expect(context.gains[0]?.gain.value).toBe(0.4);
  });

  it("changes the master gain when the volume is set after unlock", async () => {
    const { service, context } = await unlockedFixture();
    service.setVolume(0);
    expect(context.gains[0]?.gain.value).toBe(0);
    service.setVolume(1);
    expect(context.gains[0]?.gain.value).toBe(1);
  });

  it.each([-0.001, 1.001, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects the volume %s",
    (volume) => {
      const { service } = createFixture();
      expect(() => {
        service.setVolume(volume);
      }).toThrow(expect.objectContaining({ code: "INVALID_VOLUME" }));
    },
  );
});

describe("web audio service samples", () => {
  it("loads, decodes and starts a sample, then releases it when it has ended", async () => {
    const { service, context, clock, loadSample } = await unlockedFixture();
    context.decodedDurationSec = 0.17;
    await service.playSample("tock.mp3", { id: "tock", volume: 0.5 });
    expect(loadSample).toHaveBeenCalledWith("tock.mp3");
    const [source] = context.sources;
    expect(source?.buffer).toEqual({ duration: 0.17 });
    expect(source?.loop).toBe(false);
    expect(source?.startedAt).toBe(0);
    const sampleGain = context.gains[1];
    expect(sampleGain?.gain.value).toBe(0.5);
    expect(source?.connections).toEqual([sampleGain]);
    expect(sampleGain?.connections).toEqual([context.gains[0]]);
    clock.advanceBy(169);
    expect(sampleGain?.disconnectCount).toBe(0);
    clock.advanceBy(1);
    expect(sampleGain?.disconnectCount).toBe(1);
    expect(source?.stoppedAt).toBe(0);
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("loops a sample until it is stopped and never schedules its end", async () => {
    const { service, context, clock } = await unlockedFixture();
    await service.playSample("loop.mp3", { id: "loop", loop: true });
    expect(context.sources[0]?.loop).toBe(true);
    expect(clock.pendingTimerCount()).toBe(0);
    expect(context.gains[1]?.gain.value).toBe(1);
    service.stopSample("loop");
    expect(context.sources[0]?.stoppedAt).toBe(0);
  });

  it("stops a playing sample and cancels its end timer", async () => {
    const { service, context, clock } = await unlockedFixture();
    await service.playSample("a.mp3", { id: "a" });
    service.stopSample("a");
    expect(context.gains[1]?.disconnectCount).toBe(1);
    expect(clock.pendingTimerCount()).toBe(0);
    service.stopSample("a");
    expect(context.gains[1]?.disconnectCount).toBe(1);
  });

  it("cancels a sample that is stopped while it is still loading", async () => {
    const { service, context, loadSample } = await unlockedFixture();
    let finishLoading: (bytes: ArrayBuffer) => void = () => undefined;
    loadSample.mockReturnValueOnce(
      new Promise<ArrayBuffer>((resolve) => {
        finishLoading = resolve;
      }),
    );
    const playing = service.playSample("slow.mp3", { id: "slow" });
    service.stopSample("slow");
    finishLoading(ONE_SECOND_BYTES);
    await playing;
    expect(context.sources).toHaveLength(0);
  });

  it("drops a load that was replaced by a newer request with the same id", async () => {
    const { service, context, loadSample } = await unlockedFixture();
    let finishFirst: (bytes: ArrayBuffer) => void = () => undefined;
    loadSample.mockReturnValueOnce(
      new Promise<ArrayBuffer>((resolve) => {
        finishFirst = resolve;
      }),
    );
    const first = service.playSample("one.mp3", { id: "same" });
    const second = service.playSample("two.mp3", { id: "same" });
    await second;
    finishFirst(ONE_SECOND_BYTES);
    await first;
    expect(context.sources).toHaveLength(1);
  });

  it("replaces a playing sample that is played again with the same id", async () => {
    const { service, context } = await unlockedFixture();
    await service.playSample("a.mp3", { id: "a" });
    await service.playSample("a.mp3", { id: "a" });
    expect(context.sources).toHaveLength(2);
    expect(context.gains[1]?.disconnectCount).toBe(1);
  });

  it("reports a file that cannot be loaded as SAMPLE_LOAD_FAILED and forgets it", async () => {
    const { service, loadSample, context } = await unlockedFixture();
    const cause = new Error("404");
    loadSample.mockRejectedValueOnce(cause);
    const failure = await rejectionOf(service.playSample("missing.mp3", { id: "m" }));
    expect(failure.code).toBe("SAMPLE_LOAD_FAILED");
    expect(failure.message).toContain("404");
    expect(context.sources).toHaveLength(0);
    service.stopSample("m");
  });

  it("reports a file that cannot be decoded as SAMPLE_LOAD_FAILED", async () => {
    const { service, context } = await unlockedFixture();
    context.decodeError = new Error("bad data");
    await expect(service.playSample("bad.mp3", { id: "bad" })).rejects.toBeInstanceOf(AudioError);
  });

  it("rejects sample options with an empty id or a volume out of range", async () => {
    const { service } = await unlockedFixture();
    await expect(service.playSample("a.mp3", { id: "" })).rejects.toMatchObject({
      code: "INVALID_SAMPLE_OPTIONS",
    });
    await expect(service.playSample("a.mp3", { id: "a", volume: 1.5 })).rejects.toMatchObject({
      code: "INVALID_SAMPLE_OPTIONS",
    });
  });

  it("stops the samples through stopSample only for the given id", async () => {
    const { service, context } = await unlockedFixture();
    await service.playSample("a.mp3", { id: "a" });
    await service.playSample("b.mp3", { id: "b" });
    service.stopSample("a");
    expect(context.sources[0]?.stoppedAt).toBe(0);
    expect(context.sources[1]?.stoppedAt).toBeUndefined();
  });
});

describe("web audio service default sample loader", () => {
  it("fetches the sample URL when no loader is given", async () => {
    const clock = createFakeClock(0);
    const context = new FakeAudioContext(clock);
    const fetchStub = vi.fn<(url: string) => Promise<Response>>(() =>
      Promise.resolve(new Response(ONE_SECOND_BYTES)),
    );
    vi.stubGlobal("fetch", fetchStub);
    const service = createWebAudioService(() => context, clock);
    await service.unlock();
    await service.playSample("/sounds/tock.mp3", { id: "tock" });
    expect(fetchStub).toHaveBeenCalledWith("/sounds/tock.mp3");
    expect(context.sources).toHaveLength(1);
  });

  it("reports an HTTP error status as SAMPLE_LOAD_FAILED", async () => {
    const clock = createFakeClock(0);
    const context = new FakeAudioContext(clock);
    vi.stubGlobal(
      "fetch",
      vi.fn<(url: string) => Promise<Response>>(() =>
        Promise.resolve(new Response("nope", { status: 404 })),
      ),
    );
    const service = createWebAudioService(() => context, clock);
    await service.unlock();
    await expect(service.playSample("/missing.mp3", { id: "x" })).rejects.toMatchObject({
      code: "SAMPLE_LOAD_FAILED",
    });
  });
});

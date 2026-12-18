import { describe, expect, it } from "vitest";

import type { ToneDefinition } from "@openresus/device-sdk";

import { soundingPriorityOf } from "./alarm-tone-engine.js";
import { QUIET, rig } from "./alarm-tone-engine.test-support.js";

describe("MonitorD3 alarm tone engine", () => {
  it("D3-SND-009 plays the tone of the highest audible priority only, and none without an audible alarm", () => {
    const { calls, apply } = rig();
    apply(QUIET);
    expect(calls).toEqual([]);
    apply({ ...QUIET, audible: "medium" });
    expect(calls).toEqual(["play tone-alarm-medium 0.2"]);
  });

  it("D3-SND-010 a priority change stops the old tone and starts the new one at its pass start", () => {
    const { calls, apply } = rig();
    apply({ ...QUIET, audible: "low" });
    apply({ ...QUIET, audible: "high" });
    apply({ ...QUIET, audible: "medium" });
    expect(calls).toEqual([
      "play tone-alarm-low 0.2",
      "stop tone-alarm-low",
      "play tone-alarm-high 0.2",
      "stop tone-alarm-high",
      "play tone-alarm-medium 0.2",
    ]);
  });

  it("D3-SND-010 the same priority does not restart the tone, also when the volume or the interval changes meanwhile", () => {
    const { calls, apply } = rig();
    apply({ ...QUIET, audible: "high" });
    apply({ ...QUIET, audible: "high" });
    apply({ ...QUIET, audible: "high", volume: 9, intervals: { highS: 3, mediumS: 20, lowS: 20 } });
    expect(calls).toEqual(["play tone-alarm-high 0.2"]);
  });

  it("D3-SND-010 silence stops the tone at once, and the tone starts again at its pass start afterwards", () => {
    const { calls, apply } = rig();
    apply({ ...QUIET, audible: "high" });
    apply(QUIET);
    apply({ ...QUIET, audible: "high" });
    expect(calls).toEqual([
      "play tone-alarm-high 0.2",
      "stop tone-alarm-high",
      "play tone-alarm-high 0.2",
    ]);
  });

  it("D3-SND-010 a pause or audio off stops the alarm tone at once", () => {
    const { calls, apply } = rig();
    apply({ ...QUIET, audible: "medium" });
    apply({ ...QUIET, audible: "medium", paused: true });
    expect(calls).toEqual(["play tone-alarm-medium 0.2", "stop tone-alarm-medium"]);
  });

  it("D3-SND-011 the pass of a started tone carries the interval of the profile: high 3 s, medium 30 s, low 16 s", () => {
    const { tones, apply } = rig();
    const intervals = { highS: 3, mediumS: 30, lowS: 16 };
    apply({ ...QUIET, audible: "high", intervals });
    apply({ ...QUIET, audible: "medium", intervals });
    apply({ ...QUIET, audible: "low", intervals });
    expect(tones.map((tone) => tone.segments.at(-1)?.durationMs)).toEqual([2860, 29_950, 15_790]);
  });

  it("D3-SND-012 a special request plays at gain 1.0 whatever the volume, and a pause does not silence it", () => {
    const { calls, apply } = rig();
    apply({ ...QUIET, audible: "high", special: true, volume: 1, paused: true });
    expect(calls).toEqual(["play tone-alarm-high 1"]);
  });

  it("D3-SND-012 a request that is not special plays at the volume: 1 gives 0.1 and 10 gives 1.0", () => {
    const quiet = rig();
    quiet.apply({ ...QUIET, audible: "low", volume: 1 });
    expect(quiet.calls).toEqual(["play tone-alarm-low 0.1"]);
    const loud = rig();
    loud.apply({ ...QUIET, audible: "low", volume: 10 });
    expect(loud.calls).toEqual(["play tone-alarm-low 1"]);
  });

  it("D3-SND-013 every increase of the reminder triggers plays one pass of the reminder tone at the reminder volume", () => {
    const { calls, apply } = rig();
    apply({ ...QUIET, reminderTriggers: 1, reminderVolume: "high" });
    apply({ ...QUIET, reminderTriggers: 1, reminderVolume: "high" });
    apply({ ...QUIET, reminderTriggers: 2, reminderVolume: "low" });
    expect(calls).toEqual(["play tone-alarm-reminder 1", "play tone-alarm-reminder 0.3"]);
  });

  it("D3-SND-010 a reset forgets the tone and the triggers, so the next request starts from silence", () => {
    const { calls, apply, reset } = rig();
    apply({ ...QUIET, audible: "high", reminderTriggers: 1 });
    reset();
    apply({ ...QUIET, audible: "high", reminderTriggers: 1 });
    expect(calls).toEqual([
      "play tone-alarm-reminder 0.6",
      "play tone-alarm-high 0.2",
      "play tone-alarm-reminder 0.6",
      "play tone-alarm-high 0.2",
    ]);
  });

  it("D3-SND-009 D3-SND-012 the priority that sounds: none, the audible one, none under a pause, the audible one under a pause for a special alarm", () => {
    expect(soundingPriorityOf(QUIET)).toBeUndefined();
    expect(soundingPriorityOf({ ...QUIET, audible: "low" })).toBe("low");
    expect(soundingPriorityOf({ ...QUIET, audible: "low", paused: true })).toBeUndefined();
    expect(soundingPriorityOf({ ...QUIET, audible: "low", paused: true, special: true })).toBe(
      "low",
    );
  });

  it("D3-ALM-126 D3-ALM-151 a new volume or interval is carried out at the start of the next pass: the same tone again with the new gain, nothing before", () => {
    const { calls, apply, clock } = rig();
    apply({ ...QUIET, audible: "medium" });
    clock.advanceBy(3000);
    apply({ ...QUIET, audible: "medium", volume: 8 });
    clock.advanceBy(21_000 - 3000 - 1);
    expect(calls).toEqual(["play tone-alarm-medium 0.2"]);
    clock.advanceBy(1);
    expect(calls).toEqual(["play tone-alarm-medium 0.2", "play tone-alarm-medium 0.8"]);
    clock.advanceBy(21_000);
    expect(calls).toHaveLength(2);
  });

  it("D3-ALM-126 a change that returns before the pass ends, a priority change and silence cancel the pending restart", () => {
    const { calls, apply, clock } = rig();
    apply({ ...QUIET, audible: "medium" });
    apply({ ...QUIET, audible: "medium", volume: 8 });
    apply({ ...QUIET, audible: "medium" });
    clock.advanceBy(60_000);
    expect(calls).toEqual(["play tone-alarm-medium 0.2"]);
    apply({ ...QUIET, audible: "medium", volume: 8 });
    apply(QUIET);
    clock.advanceBy(60_000);
    expect(calls).toEqual(["play tone-alarm-medium 0.2", "stop tone-alarm-medium"]);
  });

  it("D3-ALM-126 a change exactly at a pass start restarts at once; a second change before it only moves the gain the restart uses", () => {
    const { calls, apply, clock } = rig();
    apply({ ...QUIET, audible: "low" });
    clock.advanceBy(20_000);
    apply({ ...QUIET, audible: "low", volume: 4 });
    expect(calls).toEqual(["play tone-alarm-low 0.2", "play tone-alarm-low 0.4"]);
    clock.advanceBy(5000);
    apply({ ...QUIET, audible: "low", volume: 5 });
    apply({ ...QUIET, audible: "low", volume: 6 });
    clock.advanceBy(15_000);
    expect(calls.at(-1)).toBe("play tone-alarm-low 0.6");
  });

  it("D3-ALM-126 an interval that changes meanwhile is carried out at the next pass start with the new final silence", () => {
    const { calls, tones, apply, clock } = rig();
    apply({ ...QUIET, audible: "high" });
    clock.advanceBy(1000);
    apply({ ...QUIET, audible: "high", intervals: { highS: 3, mediumS: 20, lowS: 20 } });
    clock.advanceBy(12_500);
    expect(calls).toHaveLength(2);
    const pass = (tone: ToneDefinition | undefined): number =>
      (tone?.segments ?? []).reduce((sum, segment) => sum + segment.durationMs, 0);
    expect([pass(tones[0]), pass(tones[1])]).toEqual([13_500, 6500]);
  });

  it.each([0.5, 2.4, -1])(
    "D3-ALM-126 D3-SND-011 a timer that fires %s ms off the pass boundary still applies a new volume at that boundary, once, and the next change at the next one",
    (skewMs) => {
      const { calls, times, apply, clock } = rig(skewMs);
      clock.advanceBy(1000);
      apply({ ...QUIET, audible: "medium" });
      clock.advanceBy(3000);
      apply({ ...QUIET, audible: "medium", volume: 8 });
      clock.advanceTo(21_999.4);
      expect(calls).toEqual(["play tone-alarm-medium 0.2"]);
      clock.advanceTo(22_010);
      expect(calls).toEqual(["play tone-alarm-medium 0.2", "play tone-alarm-medium 0.8"]);
      expect(times[1]).toBeGreaterThanOrEqual(22_000);
      expect(times[1]).toBeLessThan(22_004);
      clock.advanceTo(30_000);
      apply({ ...QUIET, audible: "medium", volume: 5 });
      clock.advanceTo(42_990);
      expect(calls).toHaveLength(2);
      clock.advanceTo(43_010);
      expect(calls).toEqual([
        "play tone-alarm-medium 0.2",
        "play tone-alarm-medium 0.8",
        "play tone-alarm-medium 0.5",
      ]);
      clock.advanceTo(200_000);
      expect(calls).toHaveLength(3);
    },
  );

  it.each([0.5, 2.4, -1])(
    "D3-ALM-151 D3-SND-011 a new interval is applied at the next pass boundary with a timer %s ms off, not deferred for ever",
    (skewMs) => {
      const { tones, times, apply, clock } = rig(skewMs);
      apply({ ...QUIET, audible: "high" });
      clock.advanceBy(1000);
      apply({ ...QUIET, audible: "high", intervals: { highS: 3, mediumS: 20, lowS: 20 } });
      clock.advanceTo(13_510);
      expect(tones).toHaveLength(2);
      expect(times[1]).toBeGreaterThanOrEqual(13_500);
      const pass = (tone: ToneDefinition | undefined): number =>
        (tone?.segments ?? []).reduce((sum, segment) => sum + segment.durationMs, 0);
      expect([pass(tones[0]), pass(tones[1])]).toEqual([13_500, 6500]);
      clock.advanceTo(100_000);
      expect(tones).toHaveLength(2);
    },
  );
});

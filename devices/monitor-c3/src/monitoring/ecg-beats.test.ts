import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import { freshMonitoring } from "./channel-state.js";
import { HEART_FLASH_MS, onHrFirst, onHrNoBeat, onQrs } from "./ecg-beats.js";
import { patientWith } from "./fixtures.test-support.js";

import type { ChannelEffect } from "./channel-effects.js";
import type { EcgChannel } from "./channel-state.js";
import type { QrsInput } from "./ecg-beats.js";

const VALID: EcgChannel = { ...freshMonitoring(monitorC3FactoryProfile).ecg, upperValid: true };

function qrsInput(patch: Partial<QrsInput> = {}): QrsInput {
  return {
    patient: patientWith(),
    mode: "monitoring",
    setup: monitorC3FactoryProfile,
    nowMs: 0,
    pacerActive: false,
    qrsVolume: "off",
    toneAllowed: true,
    markersOn: true,
    spo2: undefined,
    ...patch,
  };
}

function timers(
  effects: readonly ChannelEffect[],
): readonly (readonly [string, number | undefined])[] {
  return effects.flatMap((effect) =>
    effect.kind === "timer" ? [[effect.name, effect.delayMs] as const] : [],
  );
}

describe("a QRS", () => {
  it("C3-ECG-007 EC15 lights the heart symbol for 200 ms at each QRS that drives the HR", () => {
    const result = onQrs(VALID, qrsInput(), 1000);
    expect(result.state.heart).toBe("ecg");
    expect(timers(result.effects)).toContainEqual(["heartFlash", HEART_FLASH_MS]);
    expect(HEART_FLASH_MS).toBe(200);
  });

  it("C3-ECG-017 EC15 restarts the 3.3 s without a beat at each QRS and starts the first-value wait after the bars", () => {
    const result = onQrs(VALID, qrsInput(), 1000);
    expect(timers(result.effects)).toContainEqual(["hrNoBeat", 3300]);
    expect(result.state.hrState).toBe("pending");
    expect(timers(result.effects)).toContainEqual(["hrFirst", 5000]);
    const later = onQrs({ ...result.state, hrState: "pending" }, qrsInput(), 2000);
    expect(timers(later.effects).map(([name]) => name)).not.toContain("hrFirst");
  });

  it("C3-ECG-018 EC17 shows the first value only when the 5 s have passed, from the intervals so far", () => {
    const state = [0, 1000, 2000].reduce(
      (current, at) => onQrs(current, qrsInput(), at).state,
      VALID,
    );
    expect(state.hr).toBeUndefined();
    const first = onHrFirst(state);
    expect(first.hrState).toBe("value");
    expect(first.hr).toBe(60);
  });

  it("C3-ECG-017 EC15 redraws the value at each QRS once it is shown", () => {
    const shown = onHrFirst(
      [0, 1000, 2000].reduce((current, at) => onQrs(current, qrsInput(), at).state, VALID),
    );
    const faster = onQrs(shown, qrsInput(), 2500).state;
    expect(faster.hr).toBe(Math.round(60_000 / ((1000 + 1000 + 500) / 3)));
  });

  it("C3-ECG-017 EC19 shows the bars while the rate is outside 18 to 300 and the value again when it is back", () => {
    const shown = onHrFirst(
      [0, 1000].reduce((current, at) => onQrs(current, qrsInput(), at).state, VALID),
    );
    const slow = onQrs(shown, qrsInput(), 10_000).state;
    expect(slow.hr).toBeUndefined();
    expect(slow.hrState).toBe("value");
    const normal = [10_800, 11_600, 12_400, 13_200, 14_000, 14_800, 15_600, 16_400, 17_200].reduce(
      (current, at) => onQrs(current, qrsInput(), at).state,
      slow,
    );
    expect(normal.hr).toBe(75);
  });

  it("C3-ECG-017 EC18 shows the bars after 3.3 s without a QRS and forgets the intervals", () => {
    const shown = onHrFirst(
      [0, 1000, 2000].reduce((current, at) => onQrs(current, qrsInput(), at).state, VALID),
    );
    const none = onHrNoBeat(shown);
    expect(none).toMatchObject({ hrState: "none", beats: [], hr: undefined });
    expect(onHrNoBeat(none)).toBe(none);
    expect(onHrFirst(none)).toBe(none);
  });

  it("C3-ECG-017 does not take a QRS while the upper lead is not valid", () => {
    const invalid: EcgChannel = { ...VALID, upperValid: false };
    const result = onQrs(invalid, qrsInput(), 1000);
    expect(result.state).toBe(invalid);
    expect(result.effects).toEqual([]);
  });

  it("C3-ECG-017 OQ-593 starts the first-value wait again at the first QRS after the bars (EC18 to a new rhythm)", () => {
    const none = onHrNoBeat({ ...VALID, hrState: "value", beats: [0, 1000], hr: 60 });
    const resumed = onQrs(none, qrsInput(), 9000);
    expect(resumed.state.hrState).toBe("pending");
    expect(resumed.state.beats).toEqual([9000]);
  });

  it("C3-ECG-017 OQ-593 shows the bars when the 5 s end without an interval, and the first QRS after them waits 5 s again", () => {
    const quiet = onHrFirst({ ...VALID, hrState: "pending" });
    expect(quiet.hrState).toBe("none");
    const first = onQrs(quiet, qrsInput(), 6000);
    expect(first.state.hrState).toBe("pending");
    expect(first.effects).toContainEqual({ kind: "timer", name: "hrFirst", delayMs: 5000 });
    const single = onHrFirst(onQrs({ ...VALID, hrState: "pending" }, qrsInput(), 4000).state);
    expect(single.hrState).toBe("none");
    expect(single.hr).toBeUndefined();
  });
});

describe("the QRS markers", () => {
  it("C3-ECG-008 adds a marker at the time of the QRS while ecg.qrsMarker is on", () => {
    const result = onQrs(VALID, qrsInput({ markersOn: true }), 1000);
    expect(result.state.marks).toEqual([1000]);
  });

  it("C3-ECG-008 centres the marker on the QRS: its onset plus half of its duration", () => {
    const result = onQrs(VALID, qrsInput({ markersOn: true }), 1000, 100);
    expect(result.state.marks).toEqual([1050]);
  });

  it("C3-ECG-008 adds no marker while ecg.qrsMarker is off and no sync mode shows them", () => {
    const result = onQrs(VALID, qrsInput({ markersOn: false }), 1000);
    expect(result.state.marks).toEqual([]);
  });

  it("C3-ECG-008 forgets a marker once the sweep has erased it", () => {
    const state = onQrs(VALID, qrsInput({ nowMs: 0 }), 0).state;
    const later = onQrs(state, qrsInput({ nowMs: 30_000 }), 30_000).state;
    expect(later.marks).toEqual([30_000]);
  });
});

describe("the QRS tone", () => {
  it("C3-ECG-022 sounds one tone per QRS while the volume is not Off", () => {
    expect(onQrs(VALID, qrsInput({ qrsVolume: 4 }), 1000).effects).toContainEqual({ kind: "tone" });
    expect(onQrs(VALID, qrsInput({ qrsVolume: "off" }), 1000).effects).not.toContainEqual({
      kind: "tone",
    });
  });

  it("C3-ECG-034 keeps the tone silent while the CPR metronome runs", () => {
    expect(
      onQrs(VALID, qrsInput({ qrsVolume: 10, toneAllowed: false }), 1000).effects,
    ).not.toContainEqual({ kind: "tone" });
  });

  it("C3-ECG-022 OQ-588 OQ-753 follows the SpO2 value with the pitch of the Dynamic tone, and keeps the factory pitch without one", () => {
    const dynamic = {
      ...monitorC3FactoryProfile,
      qrsPulseTone: { ...monitorC3FactoryProfile.qrsPulseTone, dynamic: true },
    };
    const result = onQrs(VALID, qrsInput({ qrsVolume: 6, setup: dynamic, spo2: 75 }), 1000);
    expect(result.effects).toContainEqual({ kind: "tone", pitchHz: 700 });
    const noValue = onQrs(VALID, qrsInput({ qrsVolume: 6, setup: dynamic, spo2: undefined }), 1000);
    expect(noValue.effects).toContainEqual({ kind: "tone" });
  });
});

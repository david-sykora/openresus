import { describe, expect, it } from "vitest";

import { TOCK_MS, VENTILATION_PAUSE_MS } from "./constants.js";
import { send } from "./harness.test-support.js";
import {
  inMetronome,
  ratiosProfile,
  runningMetronome,
  selectRow,
  settingOf,
} from "./metronome-rig.test-support.js";

import type { CprSetting } from "../metronome/index.js";
import type { VoiceId } from "./effects.js";
import type { Harness } from "./harness.test-support.js";

/** How many tocks the metronome has played. */
function tocksOf(harness: Harness): number {
  return harness.tones.filter((tone) => tone === "tone-metronome-tock").length;
}

interface RatioCase {
  readonly setting: CprSetting;
  /** The row of the `CPR Metronome` menu. */
  readonly row: number;
  readonly compressions: number;
  readonly voice: VoiceId;
  /** The pause for the ventilations in milliseconds. */
  readonly pauseMs: number;
}

const CASES: readonly RatioCase[] = [
  {
    setting: "adultNoAirway",
    row: 0,
    compressions: 30,
    voice: "voice-ventilate",
    pauseMs: 2 * VENTILATION_PAUSE_MS,
  },
  { setting: "adultAirway", row: 1, compressions: 10, voice: "voice-ventilate-once", pauseMs: 0 },
  {
    setting: "youthNoAirway",
    row: 3,
    compressions: 15,
    voice: "voice-ventilate",
    pauseMs: 2 * VENTILATION_PAUSE_MS,
  },
  { setting: "youthAirway", row: 4, compressions: 10, voice: "voice-ventilate-once", pauseMs: 0 },
];

/** A running metronome with a setting, selected at once so that the cycle still begins at 0 ms. */
function runningWith(setting: RatioCase): Harness {
  const harness = runningMetronome();
  if (setting.row !== 0) {
    selectRow(harness, setting.row);
  }
  return harness;
}

describe("the tocks", () => {
  it("ME10 L15-CPR-001 plays a tock at once and then one every 600 ms", () => {
    const harness = runningMetronome();
    expect(TOCK_MS).toBe(600);
    expect(tocksOf(harness)).toBe(1);
    harness.clock.advanceBy(TOCK_MS - 1);
    expect(tocksOf(harness)).toBe(1);
    harness.clock.advanceBy(1);
    expect(tocksOf(harness)).toBe(2);
    harness.clock.advanceBy(5 * TOCK_MS);
    expect(tocksOf(harness)).toBe(7);
    expect(harness.voices).toEqual([]);
  });

  it("L15-CPR-001 the tocks come at 100 per minute", () => {
    const harness = runningMetronome(ratiosProfile({ adultNoAirwayRatio: "30:0" }));
    harness.clock.advanceBy(60_000 - 1);
    expect(tocksOf(harness)).toBe(100);
  });
});

describe.each(CASES)("the cycle of $setting", (ratio) => {
  it(`ME11 L15-CPR-003 L15-CPR-002 plays ${String(ratio.compressions)} tocks and then the ventilations`, () => {
    const harness = runningWith(ratio);
    expect(settingOf(harness)).toBe(ratio.setting);
    harness.clock.advanceBy((ratio.compressions - 1) * TOCK_MS);
    expect(tocksOf(harness)).toBe(ratio.compressions);
    harness.clock.advanceBy(TOCK_MS - 1);
    expect(tocksOf(harness)).toBe(ratio.compressions);
  });

  it(`ME11 L15-CPR-003 starts ${ratio.voice} with the third tock before the end of the cycle`, () => {
    const harness = runningWith(ratio);
    const voiceTock = ratio.compressions - 2;
    harness.clock.advanceBy((voiceTock - 2) * TOCK_MS);
    expect(harness.voices).toEqual([]);
    harness.clock.advanceBy(TOCK_MS);
    expect(harness.voices).toEqual([ratio.voice]);
    harness.clock.advanceBy(TOCK_MS);
    expect(harness.voices).toHaveLength(1);
  });

  it(`ME12 L15-CPR-003 pauses the compressions for ${String(ratio.pauseMs)} ms`, () => {
    const harness = runningWith(ratio);
    harness.clock.advanceBy(ratio.compressions * TOCK_MS);
    if (ratio.pauseMs === 0) {
      expect(inMetronome(harness, "compressions")).toBe(true);
      expect(tocksOf(harness)).toBe(ratio.compressions + 1);
      return;
    }
    expect(inMetronome(harness, "ventilations")).toBe(true);
    harness.clock.advanceBy(ratio.pauseMs - 1);
    expect(tocksOf(harness)).toBe(ratio.compressions);
    harness.clock.advanceBy(1);
    expect(inMetronome(harness, "compressions")).toBe(true);
    expect(tocksOf(harness)).toBe(ratio.compressions + 1);
  });

  it("ME11 L15-CPR-003 prompts again in the next cycle", () => {
    const harness = runningWith(ratio);
    const cycleMs = ratio.compressions * TOCK_MS + ratio.pauseMs;
    harness.clock.advanceBy(2 * cycleMs);
    expect(harness.voices).toEqual([ratio.voice, ratio.voice]);
  });
});

describe("edge ratios", () => {
  it("L15-CPR-003 a ratio without ventilations plays no voice and does not pause", () => {
    const harness = runningMetronome(ratiosProfile({ adultNoAirwayRatio: "10:0" }));
    harness.clock.advanceBy(25 * TOCK_MS);
    expect(harness.voices).toEqual([]);
    expect(inMetronome(harness, "compressions")).toBe(true);
    expect(tocksOf(harness)).toBe(26);
  });

  it("L15-CPR-003 a cycle of two compressions starts the voice with its first tock", () => {
    const harness = runningMetronome(ratiosProfile({ adultNoAirwayRatio: "2:2" }));
    expect(harness.voices).toEqual(["voice-ventilate"]);
  });

  it("L15-CPR-003 a ratio of 0 compressions counts as 1", () => {
    const harness = runningMetronome(ratiosProfile({ adultNoAirwayRatio: "0:2" }));
    harness.clock.advanceBy(TOCK_MS);
    expect(inMetronome(harness, "ventilations")).toBe(true);
    expect(tocksOf(harness)).toBe(1);
  });
});

describe("the end of the metronome", () => {
  it("ME07 L15-CPR-001 no tock or voice comes after the metronome stops", () => {
    const harness = runningMetronome();
    send(harness, { type: "metronome.stop" });
    const tocks = tocksOf(harness);
    harness.clock.advanceBy(60_000);
    expect(tocksOf(harness)).toBe(tocks);
    expect(harness.voices).toEqual([]);
  });
});

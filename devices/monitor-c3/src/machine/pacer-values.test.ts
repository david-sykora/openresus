import { describe, expect, it } from "vitest";

import { PACER_RANGES, PACER_START_VALUES } from "../fixed-settings.js";
import { freshPacer } from "../pacer/pacer-model.js";
import {
  click,
  detents,
  giveHr,
  labelsOf,
  pacerModeRig,
  pacerOf,
  pacingPayloads,
  pulseTimes,
  setIntensity,
  stimNow,
} from "./pacer-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function intensityOf(harness: Harness): number {
  return pacerOf(harness).intensityMa;
}

function frequencyOf(harness: Harness): number {
  return pacerOf(harness).frequency;
}

describe("the start values and the ranges", () => {
  it("C3-SET-115 C3-PAC-002 the region starts with the constants PACER_START_VALUES", () => {
    expect(freshPacer()).toMatchObject({
      mode: PACER_START_VALUES.mode,
      intensityMa: PACER_START_VALUES.currentMa,
      frequency: PACER_START_VALUES.rateBpm,
    });
  });

  it("C3-SET-116 C3-PAC-026 the ranges of the constants are what the jog dial reaches", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    detents(harness, 1, 100);
    expect(frequencyOf(harness)).toBe(PACER_RANGES.frequency.maxPerMin);
    detents(harness, -1, 100);
    expect(frequencyOf(harness)).toBe(PACER_RANGES.frequency.minPerMin);
    click(harness, "soft3");
    detents(harness, 1, 100);
    expect(intensityOf(harness)).toBe(PACER_RANGES.intensity.maxMa);
    detents(harness, -1, 100);
    expect(intensityOf(harness)).toBe(PACER_RANGES.intensity.minMa);
  });
});

describe("the intensity", () => {
  it("C3-PAC-020 PA06 the first detent up from 0 mA gives 10 mA, then 5 mA steps up to 150 mA", () => {
    const harness = pacerModeRig();
    click(harness, "soft3");
    const seen: number[] = [];
    for (let detent = 0; detent < 31; detent += 1) {
      detents(harness, 1);
      seen.push(intensityOf(harness));
    }
    expect(seen.slice(0, 4)).toEqual([10, 15, 20, 25]);
    expect(seen.at(28)).toBe(150);
    expect(seen.slice(29)).toEqual([150, 150]);
  });

  it("C3-PAC-020 PA07 counter-clockwise lowers the intensity the same way down to 0 mA, where a further detent has no effect", () => {
    const harness = pacerModeRig();
    setIntensity(harness, 30);
    click(harness, "soft3");
    const seen: number[] = [];
    for (let detent = 0; detent < 7; detent += 1) {
      detents(harness, -1);
      seen.push(intensityOf(harness));
    }
    expect(seen).toEqual([25, 20, 15, 10, 0, 0, 0]);
  });

  it("C3-PAC-021 C3-PAC-022 PA10 PA06 a new intensity applies at once while the field is selected: the pacer starts above 0 mA and every step is reported", () => {
    const harness = pacerModeRig();
    click(harness, "soft3");
    expect(pacerOf(harness).therapy).toBe("inactive");
    detents(harness, 1);
    expect(pacerOf(harness)).toMatchObject({ therapy: "running", panel: "editIntensity" });
    expect(pacerOf(harness).overlay).toBeUndefined();
    detents(harness, 1);
    expect(pacingPayloads(harness)).toEqual([
      { on: true, rateBpm: 70, currentMa: 10, mode: "demand", paused: false, overdrive: false },
      { on: true, rateBpm: 70, currentMa: 15, mode: "demand", paused: false, overdrive: false },
    ]);
  });

  it("C3-PAC-022 pacing begins at the first detent above 0 mA: the first pulse follows after the selection ended, with the field still selected", () => {
    const harness = pacerModeRig();
    const start = harness.clock.now();
    click(harness, "soft3");
    detents(harness, 1);
    harness.clock.advanceBy(1700);
    expect(pulseTimes(harness)).toEqual([]);
    harness.clock.advanceBy(100);
    expect(pulseTimes(harness)).toEqual([start + 1715]);
    expect(pacerOf(harness).panel).toBe("editIntensity");
  });

  it("C3-PAC-024 PA15 PA07 lowering the intensity to 0 mA makes the pacer inactive at once: pulses and STIM stop, mode and frequency stay, the report says off", () => {
    const harness = pacerModeRig();
    setIntensity(harness, 20);
    click(harness, "soft5");
    detents(harness, 1, 2);
    click(harness, "soft7");
    click(harness, "soft3");
    detents(harness, -1, 3);
    harness.clock.advanceBy(10_000);
    expect(pacerOf(harness)).toMatchObject({
      therapy: "inactive",
      intensityMa: 0,
      frequency: 80,
      mode: "demand",
      panel: "basic",
    });
    expect(stimNow(harness)).toBe("hidden");
    const pulsesThen = pulseTimes(harness).length;
    harness.clock.advanceBy(10_000);
    expect(pulseTimes(harness)).toHaveLength(pulsesThen);
    expect(pacingPayloads(harness).at(-1)).toEqual({
      on: false,
      rateBpm: 80,
      currentMa: 0,
      mode: "demand",
      paused: false,
      overdrive: false,
    });
    expect(labelsOf(harness)).toEqual(["-", "-", "intens", "mode", "freq", "-", "-"]);
  });

  it("C3-PAC-024 PA15 the inactive pacer shows no prompt and no reset", () => {
    const harness = pacerModeRig();
    setIntensity(harness, 10);
    click(harness, "soft3");
    detents(harness, -1);
    expect(pacerOf(harness)).toMatchObject({ prompt: undefined, note: false, intensityMa: 0 });
  });

  it("C3-PAC-043 an intensity step after which the pacer runs gives an extra STIM flash of 0.4 s", () => {
    const harness = pacerModeRig();
    click(harness, "soft3");
    detents(harness, 1);
    expect(stimNow(harness)).toBe("on");
    harness.clock.advanceBy(399);
    expect(stimNow(harness)).toBe("on");
    harness.clock.advanceBy(1);
    expect(stimNow(harness)).toBe("off");
    detents(harness, 1);
    expect(stimNow(harness)).toBe("on");
  });
});

describe("the frequency", () => {
  it("C3-PAC-026 PA08 in FIX and DEMAND the frequency steps by 5 from 30 to 150 /min; at the limits a detent has no effect", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    detents(harness, 1, 16);
    expect(frequencyOf(harness)).toBe(150);
    detents(harness, 1);
    expect(frequencyOf(harness)).toBe(150);
    detents(harness, -1, 23);
    expect(frequencyOf(harness)).toBe(35);
    detents(harness, -1, 2);
    expect(frequencyOf(harness)).toBe(30);
  });

  it("C3-PAC-026 PA08 the frequency applies at once to the report while the pacer is active", () => {
    const harness = pacerModeRig();
    setIntensity(harness, 10);
    click(harness, "soft5");
    detents(harness, 1);
    expect(pacingPayloads(harness).at(-1)).toMatchObject({ on: true, rateBpm: 75, currentMa: 10 });
  });

  it("C3-PAC-026 PA08 while the pacer is inactive a frequency change is not reported; the next report carries it", () => {
    const harness = pacerModeRig();
    click(harness, "soft5");
    detents(harness, 1, 2);
    click(harness, "soft7");
    expect(pacingPayloads(harness)).toEqual([]);
    setIntensity(harness, 10);
    expect(pacingPayloads(harness)).toEqual([
      { on: true, rateBpm: 80, currentMa: 10, mode: "demand", paused: false, overdrive: false },
    ]);
  });

  it("C3-PAC-026 C3-PAC-033 PA20 in OVERDRIVE the frequency steps by 1 from 30 to 300 /min", () => {
    const harness = pacerModeRig();
    giveHr(harness, 100);
    click(harness, "soft4");
    click(harness, "soft5");
    expect(pacerOf(harness)).toMatchObject({ mode: "overdrive", frequency: 90 });
    click(harness, "soft5");
    detents(harness, 1, 5);
    expect(frequencyOf(harness)).toBe(95);
    detents(harness, 1, 300);
    expect(frequencyOf(harness)).toBe(300);
    detents(harness, -1, 300);
    expect(frequencyOf(harness)).toBe(30);
  });
});

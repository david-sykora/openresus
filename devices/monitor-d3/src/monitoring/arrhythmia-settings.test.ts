import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import {
  ASYSTOLE_DELAY_RANGE,
  BRADY_RANGE,
  NO_ALARM_FACTORY,
  PAUSE_TIMES_S,
  TACHY_RANGE,
  rateFactoryOf,
  thresholdsInForce,
  withThreshold,
} from "./arrhythmia-settings.js";
import { initialEcgSettings } from "./ecg-settings.js";

const SETTINGS = initialEcgSettings(monitorD3FactoryProfile);

describe("MonitorD3 arrhythmia thresholds", () => {
  it("D3-ECG-094 D3-SET-113 D3-SET-114 D3-SET-115 D3-SET-116 Extreme Tachy and Extreme Brady show and use the value of the category in force", () => {
    expect(thresholdsInForce(SETTINGS, "adult")).toEqual({
      asystoleDelayS: 5,
      vtachRateBpm: 130,
      vbrdRateBpm: 40,
      extremeTachyBpm: 160,
      extremeBradyBpm: 35,
    });
    expect(thresholdsInForce(SETTINGS, "pediatric")).toMatchObject({
      extremeTachyBpm: 180,
      extremeBradyBpm: 50,
    });
  });

  it("D3-ECG-094 a change of the extremes sets the value of the current category only; a category change shows the other category's value", () => {
    const changed = withThreshold(SETTINGS, "extremeTachy", 200, "pediatric");
    expect(thresholdsInForce(changed, "pediatric").extremeTachyBpm).toBe(200);
    expect(thresholdsInForce(changed, "adult").extremeTachyBpm).toBe(160);
    const brady = withThreshold(SETTINGS, "extremeBrady", 20, "adult");
    expect(thresholdsInForce(brady, "adult").extremeBradyBpm).toBe(20);
    expect(thresholdsInForce(brady, "pediatric").extremeBradyBpm).toBe(50);
  });

  it("D3-ECG-094 D3-SET-110 D3-SET-111 D3-SET-112 Asystole Delay, V-Tach Rate and Vbrd Rate apply at once", () => {
    const changed = withThreshold(
      withThreshold(
        withThreshold(SETTINGS, "asystoleDelayS", 9, "adult"),
        "vtachRateBpm",
        180,
        "adult",
      ),
      "vbrdRateBpm",
      55,
      "adult",
    );
    expect(thresholdsInForce(changed, "adult")).toMatchObject({
      asystoleDelayS: 9,
      vtachRateBpm: 180,
      vbrdRateBpm: 55,
    });
  });

  it("D3-ECG-093 the ranges are 3-10 s, 60-300 bpm and 15-120 bpm in steps of 5, and Pause Time offers 1.5, 2.0, 2.5", () => {
    expect(ASYSTOLE_DELAY_RANGE).toEqual({ min: 3, max: 10, step: 1 });
    expect(TACHY_RANGE).toEqual({ min: 60, max: 300, step: 5 });
    expect(BRADY_RANGE).toEqual({ min: 15, max: 120, step: 5 });
    expect(PAUSE_TIMES_S).toEqual([1.5, 2, 2.5]);
  });

  it("D3-ECG-094 OQ-2426 the items that feed no alarm have working factory values inside their ranges", () => {
    for (const category of ["adult", "pediatric"] as const) {
      const { tachyBpm, bradyBpm } = rateFactoryOf(category);
      expect(tachyBpm, category).toBeGreaterThanOrEqual(TACHY_RANGE.min);
      expect(tachyBpm, category).toBeLessThanOrEqual(TACHY_RANGE.max);
      expect(bradyBpm, category).toBeGreaterThanOrEqual(BRADY_RANGE.min);
      expect(bradyBpm, category).toBeLessThanOrEqual(BRADY_RANGE.max);
    }
    expect(PAUSE_TIMES_S).toContain(NO_ALARM_FACTORY.pauseTimeS);
  });

  it("D3-ECG-094 OQ-2426 Tachy and Brady show 120 and 50 bpm for Adu, 160 and 75 bpm for Ped", () => {
    expect(rateFactoryOf("adult")).toEqual({ tachyBpm: 120, bradyBpm: 50 });
    expect(rateFactoryOf("pediatric")).toEqual({ tachyBpm: 160, bradyBpm: 75 });
  });
});

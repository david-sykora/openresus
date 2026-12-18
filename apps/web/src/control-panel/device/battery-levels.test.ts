import { describe, expect, it } from "vitest";

import {
  BATTERY_LEVEL_OPTIONS,
  batteryOptionOf,
  hasBatteryLevelHints,
  parseBatteryLevel,
} from "./battery-levels.js";

describe("battery-levels", () => {
  it("DV-04 lists the offered levels including absent", () => {
    expect(BATTERY_LEVEL_OPTIONS).toEqual(["absent", 100, 84, 50, 20, 5, 0]);
  });

  it("DV-04 maps conditions levels to select values and parses them back", () => {
    expect(batteryOptionOf("absent")).toBe("absent");
    expect(batteryOptionOf(5)).toBe("5");
    expect(batteryOptionOf(undefined)).toBe("");
    expect(batteryOptionOf(33)).toBe("");
    expect(parseBatteryLevel("absent")).toBe("absent");
    expect(parseBatteryLevel("20")).toBe(20);
    expect(parseBatteryLevel("")).toBeUndefined();
    expect(parseBatteryLevel("33")).toBeUndefined();
  });

  it("CC-05 C3-PWR-064 gives the level texts of MonitorL15 hint words and those of MonitorC3 none", () => {
    expect(hasBatteryLevelHints("monitor-l15")).toBe(true);
    expect(hasBatteryLevelHints("monitor-c3")).toBe(false);
    expect(hasBatteryLevelHints("unknown")).toBe(true);
    expect(hasBatteryLevelHints(undefined)).toBe(true);
  });

  it("PR-11 gives the level texts of MonitorB8, which has no batteries, no hint words", () => {
    expect(hasBatteryLevelHints("monitor-b8")).toBe(false);
  });

  it("gives the level texts of MonitorD3 plain percentages, no hint words", () => {
    expect(hasBatteryLevelHints("monitor-d3")).toBe(false);
  });

  it("G1-PLT-080 gives the level texts of MonitorG1, which has no batteries, no hint words", () => {
    expect(hasBatteryLevelHints("monitor-g1")).toBe(false);
  });
});

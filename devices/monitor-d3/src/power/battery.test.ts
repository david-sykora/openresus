import { describe, expect, it } from "vitest";

import {
  batteryOfSetting,
  batterySymbolOf,
  depletedHolds,
  lowBatteryHolds,
  noBatteryHolds,
  powerAvailable,
  powerReturnedAfterDepletion,
} from "./battery.js";

describe("MonitorD3 battery thresholds", () => {
  it.each([
    [0, "empty"],
    [10, "empty"],
    [10.5, "level1"],
    [11, "level1"],
    [20, "level1"],
    [21, "level2"],
    [40, "level2"],
    [41, "level3"],
    [60, "level3"],
    [61, "level4"],
    [80, "level4"],
    [81, "level5"],
    [100, "level5"],
  ] as const)("D3-PWR-043 the battery symbol of a charge of %s %% is %s", (charge, symbol) => {
    expect(batterySymbolOf(charge)).toBe(symbol);
  });

  it("D3-PWR-043 an empty slot is the crossed outline", () => {
    expect(batterySymbolOf("absent")).toBe("absent");
  });

  it.each([
    [true, 0, true],
    [true, "absent", true],
    [false, 0.001, true],
    [false, 0, false],
    [false, "absent", false],
  ] as const)(
    "D3-PWR-030 power is available with mains %s and battery %s: %s",
    (mains, battery, expected) => {
      expect(powerAvailable(battery, mains)).toBe(expected);
    },
  );

  it.each([
    [0, false],
    [1, false],
    [2, false],
    [2.001, true],
    [3, true],
    [10, true],
    [10.001, false],
    [11, false],
    [100, false],
  ] as const)(
    "D3-PWR-044 Low Battery with mains off and a charge of %s %%: %s",
    (charge, expected) => {
      expect(lowBatteryHolds(charge, false)).toBe(expected);
      expect(lowBatteryHolds(charge, true)).toBe(false);
    },
  );

  it("D3-PWR-044 Low Battery needs a battery: an empty slot is No Battery, not low", () => {
    expect(lowBatteryHolds("absent", false)).toBe(false);
  });

  it.each([
    [0, false],
    [0.001, true],
    [1, true],
    [2, true],
    [2.001, false],
    [10, false],
  ] as const)(
    "D3-PWR-045 the depleted condition with mains off and a charge of %s %%: %s",
    (charge, expected) => {
      expect(depletedHolds(charge, false)).toBe(expected);
      expect(depletedHolds(charge, true)).toBe(false);
    },
  );

  it("D3-PWR-045 an empty slot is not depleted", () => {
    expect(depletedHolds("absent", false)).toBe(false);
  });

  it.each([
    [0, false, false],
    [1, false, false],
    [2, false, false],
    [2.001, false, true],
    [0, true, true],
    ["absent", true, true],
    ["absent", false, false],
  ] as const)(
    "D3-PWR-033 after the automatic switch-off battery %s with mains %s counts as the return of power: %s",
    (battery, mains, expected) => {
      expect(powerReturnedAfterDepletion(battery, mains)).toBe(expected);
    },
  );

  it("D3-PWR-048 No Battery is an empty slot", () => {
    expect(noBatteryHolds("absent")).toBe(true);
    expect(noBatteryHolds(0)).toBe(false);
    expect(noBatteryHolds(100)).toBe(false);
  });

  it("D3-SET-040 a simulation.battery1 setting gives a charge in percent or absent", () => {
    expect(batteryOfSetting({ kind: "charged", chargePercent: 37.5 })).toBe(37.5);
    expect(batteryOfSetting({ kind: "charged", chargePercent: 0 })).toBe(0);
    expect(batteryOfSetting({ kind: "absent" })).toBe("absent");
  });
});

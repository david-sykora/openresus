import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import {
  batteryBars,
  emptySlots,
  hasNoSupply,
  isDefibBatteryLow,
  isPowerExhausted,
  levelOfSlot,
  lowBatterySlots,
  mainsPercent,
  plugShowsCharging,
  powerLedOf,
  remainingMinutes,
  slotsOfSimulation,
  withSlotLevel,
} from "./battery-model.js";

import type { BatterySlots } from "./battery-model.js";

const FULL: BatterySlots = { slot1: 100, slot2: 100, slot3: 100 };
const EMPTY: BatterySlots = { slot1: "absent", slot2: "absent", slot3: "absent" };

describe("battery model", () => {
  it("C3-PWR-040 reads and replaces one of the three slots without touching the others", () => {
    expect(levelOfSlot(FULL, 2)).toBe(100);
    expect(withSlotLevel(FULL, 2, 40)).toEqual({ slot1: 100, slot2: 40, slot3: 100 });
    expect(withSlotLevel(FULL, 1, "absent").slot1).toBe("absent");
    expect(withSlotLevel(FULL, 3, 0).slot3).toBe(0);
    expect(levelOfSlot({ slot1: 1, slot2: 2, slot3: 3 }, 3)).toBe(3);
  });

  it("C3-PWR-040 takes the slots from the simulation group of a setup profile", () => {
    expect(slotsOfSimulation(monitorC3FactoryProfile.simulation)).toEqual(FULL);
    const mixed = slotsOfSimulation({
      ...monitorC3FactoryProfile.simulation,
      battery1: { kind: "absent" },
      battery2: { kind: "charged", chargePercent: 37.5 },
    });
    expect(mixed).toEqual({ slot1: "absent", slot2: 37.5, slot3: 100 });
  });

  it.each([
    [{ slot1: 100, slot2: 100, slot3: 100 }, 4],
    [{ slot1: 100, slot2: 100, slot3: 0 }, 3],
    [{ slot1: 75, slot2: 75, slot3: 75 }, 3],
    [{ slot1: 76, slot2: 75, slot3: 75 }, 4],
    [{ slot1: 25, slot2: 25, slot3: 25 }, 1],
    [{ slot1: 1, slot2: 0, slot3: 0 }, 1],
    [{ slot1: 0, slot2: 0, slot3: 0 }, 0],
    [EMPTY, 0],
  ] as const)("C3-PWR-042 shows %j as %i bars of the battery symbol (OQ-550)", (slots, bars) => {
    expect(batteryBars(slots)).toBe(bars);
  });

  it("C3-PWR-043 gives 570 min with three full batteries and counts an absent battery as 0", () => {
    expect(remainingMinutes(FULL)).toBe(570);
    expect(remainingMinutes({ slot1: 100, slot2: "absent", slot3: 50 })).toBe(285);
    expect(remainingMinutes({ slot1: 88, slot2: 89, slot3: 89 })).toBe(Math.round(1.9 * 266));
    expect(remainingMinutes(EMPTY)).toBe(0);
  });

  it("C3-PWR-056 shows the rounded mean charge on mains and 0 % without batteries (OQ-556)", () => {
    expect(mainsPercent(FULL)).toBe(100);
    expect(mainsPercent({ slot1: 93, slot2: 93, slot3: 94 })).toBe(93);
    expect(mainsPercent({ slot1: 100, slot2: "absent", slot3: "absent" })).toBe(33);
    expect(mainsPercent(EMPTY)).toBe(0);
  });

  it("C3-PWR-056 shows the lightning bolt on the plug while a present battery is below 100 %", () => {
    expect(plugShowsCharging(FULL)).toBe(false);
    expect(plugShowsCharging({ slot1: 100, slot2: 99.9, slot3: 100 })).toBe(true);
    expect(plugShowsCharging({ slot1: 100, slot2: "absent", slot3: 100 })).toBe(false);
    expect(plugShowsCharging(EMPTY)).toBe(false);
  });

  it("C3-PWR-045 raises Battery low per present battery below 20 % on battery operation (OQ-552)", () => {
    const slots: BatterySlots = { slot1: 19.9, slot2: 20, slot3: 0 };
    expect(lowBatterySlots(slots, false)).toEqual([1, 3]);
    expect(lowBatterySlots({ slot1: 19, slot2: "absent", slot3: 100 }, false)).toEqual([1]);
  });

  it("C3-PWR-059 raises no Battery low on mains operation", () => {
    expect(lowBatterySlots({ slot1: 0, slot2: 5, slot3: 10 }, true)).toEqual([]);
  });

  it("C3-PWR-046 raises No battery inserted per empty slot, also on mains", () => {
    expect(emptySlots({ slot1: "absent", slot2: 0, slot3: "absent" })).toEqual([1, 3]);
    expect(emptySlots(FULL)).toEqual([]);
    expect(emptySlots(EMPTY)).toEqual([1, 2, 3]);
  });

  it("C3-PWR-048 counts down only when mains is off and every present battery is at 0 % (OQ-553)", () => {
    expect(isPowerExhausted({ slot1: 0, slot2: 0, slot3: 0 }, false)).toBe(true);
    expect(isPowerExhausted({ slot1: 0, slot2: "absent", slot3: 0 }, false)).toBe(true);
    expect(isPowerExhausted({ slot1: 0, slot2: 0, slot3: 0.1 }, false)).toBe(false);
    expect(isPowerExhausted({ slot1: 0, slot2: 0, slot3: 0 }, true)).toBe(false);
    expect(isPowerExhausted(EMPTY, false)).toBe(false);
  });

  it("C3-PWR-041 has no supply only with mains off and no battery present", () => {
    expect(hasNoSupply(EMPTY, false)).toBe(true);
    expect(hasNoSupply(EMPTY, true)).toBe(false);
    expect(hasNoSupply({ slot1: "absent", slot2: 0, slot3: "absent" }, false)).toBe(false);
  });

  it("C3-PWR-049 flags a low therapy module battery for the charge time factor (OQ-692)", () => {
    expect(isDefibBatteryLow({ slot1: 100, slot2: 100, slot3: 19 }, false)).toBe(true);
    expect(isDefibBatteryLow({ slot1: 10, slot2: 10, slot3: 20 }, false)).toBe(false);
    expect(isDefibBatteryLow({ slot1: 100, slot2: 100, slot3: 19 }, true)).toBe(false);
    expect(isDefibBatteryLow({ slot1: 100, slot2: 100, slot3: "absent" }, false)).toBe(false);
  });

  it("C3-PWR-060 lights the power LED only on mains: orange while charging, green when full or empty", () => {
    expect(powerLedOf(FULL, false)).toBe("off");
    expect(powerLedOf({ slot1: 100, slot2: 93, slot3: 100 }, true)).toBe("orange");
    expect(powerLedOf(FULL, true)).toBe("green");
    expect(powerLedOf(EMPTY, true)).toBe("green");
  });
});

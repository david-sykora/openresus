import { emptySlots, lowBatterySlots } from "./battery-model.js";

import type { BatterySlots, SlotNumber } from "./battery-model.js";

/** A technical text about a battery slot: `Battery low` or `No battery inserted`. */
export interface BatteryText {
  readonly key: "batteryLow" | "noBatteryInserted";
  /** The slot, so that each module has its own entry; the module is not named (C3-PWR-045). */
  readonly instance: SlotNumber;
}

/**
 * The technical texts the batteries call for, one per module: `Battery low` for each present
 * battery below 20 % on battery operation, `No battery inserted` for each empty slot also on
 * mains (C3-PWR-045, C3-PWR-046, C3-PWR-059, OQ-552).
 *
 * @param slots - The slots.
 * @param mains - Whether external power is connected.
 * @returns The texts that must be active, `Battery low` first.
 */
export function batteryTextsOf(slots: BatterySlots, mains: boolean): readonly BatteryText[] {
  return [
    ...lowBatterySlots(slots, mains).map((instance): BatteryText => ({
      key: "batteryLow",
      instance,
    })),
    ...emptySlots(slots).map((instance): BatteryText => ({ key: "noBatteryInserted", instance })),
  ];
}

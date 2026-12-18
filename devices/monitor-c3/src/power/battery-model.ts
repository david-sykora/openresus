import type { MonitorC3SetupProfile } from "@openresus/protocol";

/** What one battery slot holds: a charge in percent (0 to 100) or `absent` (C3-PWR-040). */
export type BatteryLevel = number | "absent";

/** A battery slot of the compact device: 1 the display module, 2 the patient module, 3 the therapy module. */
export type SlotNumber = 1 | 2 | 3;

/** The three battery slots (C3-PWR-040). */
export interface BatterySlots {
  readonly slot1: BatteryLevel;
  readonly slot2: BatteryLevel;
  readonly slot3: BatteryLevel;
}

/** The slots in order. */
export const SLOT_NUMBERS: readonly SlotNumber[] = [1, 2, 3];

/** A present battery below this charge in percent raises `Battery low` on battery operation (C3-PWR-045). */
export const LOW_BATTERY_PERCENT = 20;

/** The remaining running time in minutes per percent of charge, summed over the slots (C3-PWR-043). */
const MINUTES_PER_PERCENT = 1.9;

/** The number of bars of the battery symbol when every battery is full (C3-PWR-042). */
const MAX_BARS = 4;

/** The charge in percent one bar stands for (C3-PWR-042). */
const PERCENT_PER_BAR = 25;

/** The charge of a battery that is full in percent. */
const FULL_PERCENT = 100;

/**
 * Reads the charge of one slot.
 *
 * @param slots - The slots.
 * @param slot - The slot number.
 * @returns The charge in percent or `absent`.
 */
export function levelOfSlot(slots: BatterySlots, slot: SlotNumber): BatteryLevel {
  switch (slot) {
    case 1:
      return slots.slot1;
    case 2:
      return slots.slot2;
    case 3:
      return slots.slot3;
  }
}

/**
 * Sets the charge of one slot.
 *
 * @param slots - The slots.
 * @param slot - The slot number.
 * @param level - The new charge in percent or `absent`.
 * @returns The slots with the one slot replaced.
 */
export function withSlotLevel(
  slots: BatterySlots,
  slot: SlotNumber,
  level: BatteryLevel,
): BatterySlots {
  switch (slot) {
    case 1:
      return { ...slots, slot1: level };
    case 2:
      return { ...slots, slot2: level };
    case 3:
      return { ...slots, slot3: level };
  }
}

type SimulationBattery = MonitorC3SetupProfile["simulation"]["battery1"];

function levelOfSetting(battery: SimulationBattery): BatteryLevel {
  return battery.kind === "charged" ? battery.chargePercent : "absent";
}

/**
 * The slots a setup profile sets with its simulation group (C3-SET-140, C3-SET-146, C3-SET-147).
 *
 * @param simulation - The simulation group of the profile.
 * @returns The three slots.
 */
export function slotsOfSimulation(simulation: MonitorC3SetupProfile["simulation"]): BatterySlots {
  return {
    slot1: levelOfSetting(simulation.battery1),
    slot2: levelOfSetting(simulation.battery2),
    slot3: levelOfSetting(simulation.battery3),
  };
}

function chargeOf(level: BatteryLevel): number {
  return level === "absent" ? 0 : level;
}

/** The charges of the batteries that are present, in slot order. */
function presentLevels(slots: BatterySlots): readonly number[] {
  return SLOT_NUMBERS.map((slot) => levelOfSlot(slots, slot)).filter(
    (level): level is number => level !== "absent",
  );
}

function sumOfCharges(slots: BatterySlots): number {
  return chargeOf(slots.slot1) + chargeOf(slots.slot2) + chargeOf(slots.slot3);
}

/**
 * The bars of the battery symbol: `min(4, ceil(mean charge / 25))`, an absent battery counted as
 * 0 % (C3-PWR-042, OQ-550).
 *
 * @param slots - The slots.
 * @returns 0 to 4 bars.
 */
export function batteryBars(slots: BatterySlots): number {
  const mean = sumOfCharges(slots) / SLOT_NUMBERS.length;
  return Math.min(MAX_BARS, Math.ceil(mean / PERCENT_PER_BAR));
}

/**
 * The remaining running time: `round(1.9 x (charge 1 + charge 2 + charge 3))`, an absent battery
 * counted as 0 (C3-PWR-043, OQ-551).
 *
 * @param slots - The slots.
 * @returns The remaining running time in minutes.
 */
export function remainingMinutes(slots: BatterySlots): number {
  return Math.round(MINUTES_PER_PERCENT * sumOfCharges(slots));
}

/**
 * The state of charge on mains operation: `round(mean of the three slots)`, an absent battery
 * counted as 0 % (C3-PWR-056, OQ-556).
 *
 * @param slots - The slots.
 * @returns The percent.
 */
export function mainsPercent(slots: BatterySlots): number {
  return Math.round(sumOfCharges(slots) / SLOT_NUMBERS.length);
}

/**
 * Whether the plug symbol carries the lightning bolt: at least one present battery is below 100 %
 * (C3-PWR-056).
 *
 * @param slots - The slots.
 * @returns `true` while a present battery is being charged.
 */
export function plugShowsCharging(slots: BatterySlots): boolean {
  return presentLevels(slots).some((level) => level < FULL_PERCENT);
}

/**
 * The slots whose battery raises `Battery low`: a present battery below 20 % on battery
 * operation, none on mains (C3-PWR-045, C3-PWR-059).
 *
 * @param slots - The slots.
 * @param mains - Whether external power is connected.
 * @returns The slot numbers in slot order.
 */
export function lowBatterySlots(slots: BatterySlots, mains: boolean): readonly SlotNumber[] {
  if (mains) {
    return [];
  }
  return SLOT_NUMBERS.filter((slot) => {
    const level = levelOfSlot(slots, slot);
    return level !== "absent" && level < LOW_BATTERY_PERCENT;
  });
}

/**
 * The slots that raise `No battery inserted`: every empty slot, also on mains (C3-PWR-046).
 *
 * @param slots - The slots.
 * @returns The slot numbers in slot order.
 */
export function emptySlots(slots: BatterySlots): readonly SlotNumber[] {
  return SLOT_NUMBERS.filter((slot) => levelOfSlot(slots, slot) === "absent");
}

/**
 * Whether the device has no energy left to count down: mains off, at least one battery present and
 * every present battery at 0 % (C3-PWR-048, OQ-553).
 *
 * @param slots - The slots.
 * @param mains - Whether external power is connected.
 * @returns `true` while the power-down count must run.
 */
export function isPowerExhausted(slots: BatterySlots, mains: boolean): boolean {
  const present = presentLevels(slots);
  return !mains && present.length > 0 && present.every((level) => level === 0);
}

/**
 * Whether the device has no supply at all: mains off and no battery present (C3-PWR-041,
 * C3-PWR-048).
 *
 * @param slots - The slots.
 * @param mains - Whether external power is connected.
 * @returns `true` when the device goes dark at once.
 */
export function hasNoSupply(slots: BatterySlots, mains: boolean): boolean {
  return !mains && presentLevels(slots).length === 0;
}

/**
 * Whether the therapy module battery is low: slot 3 present below 20 % and mains off
 * (C3-MAN-036, C3-PWR-049, OQ-692).
 *
 * @param slots - The slots.
 * @param mains - Whether external power is connected.
 * @returns `true` when the charge time is multiplied by 1.3.
 */
export function isDefibBatteryLow(slots: BatterySlots, mains: boolean): boolean {
  return lowBatterySlots(slots, mains).includes(3);
}

/** The colour of the power-supply LED (C3-PWR-060, OQ-573). */
export type PowerLedState = "off" | "green" | "orange";

/**
 * The power-supply LED: dark on battery operation; on mains orange while a present battery is
 * below 100 %, green when every present battery is full or none is present (C3-PWR-060).
 *
 * @param slots - The slots.
 * @param mains - Whether external power is connected.
 * @returns The LED state.
 */
export function powerLedOf(slots: BatterySlots, mains: boolean): PowerLedState {
  if (!mains) {
    return "off";
  }
  return plugShowsCharging(slots) ? "orange" : "green";
}

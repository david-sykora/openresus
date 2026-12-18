import type { MonitorD3SetupProfile } from "@openresus/protocol";

/** What the battery slot holds: a charge in percent or `"absent"` (D3-PWR-040). */
export type BatteryContent = number | "absent";

/** The battery symbol states of the screen (D3-PWR-043, D3-SCR-028). */
export type BatterySymbol =
  "absent" | "empty" | "level1" | "level2" | "level3" | "level4" | "level5";

/** `Low Battery` holds above the depleted range up to this charge (D3-PWR-044). */
const LOW_BATTERY_MAX_PERCENT = 10;

/** The depleted condition holds above 0 % up to this charge (D3-PWR-045). */
const DEPLETED_MAX_PERCENT = 2;

/** The upper edges of the battery symbol levels, in percent: `empty` to `level4`; above the last is `level5` (D3-PWR-043). */
const SYMBOL_EDGES: readonly (readonly [number, BatterySymbol])[] = [
  [10, "empty"],
  [20, "level1"],
  [40, "level2"],
  [60, "level3"],
  [80, "level4"],
];

/**
 * The charge of a present battery.
 *
 * @param battery - What the slot holds.
 * @returns The charge, or `undefined` for an empty slot.
 */
function chargeOf(battery: BatteryContent): number | undefined {
  return battery === "absent" ? undefined : battery;
}

/**
 * Whether power is available (D3-PWR-030): mains is on, or a battery is present with a charge above 0 %.
 *
 * @param battery - What the slot holds.
 * @param mains - Whether mains is on.
 * @returns `true` when the device can run.
 */
export function powerAvailable(battery: BatteryContent, mains: boolean): boolean {
  return mains || (chargeOf(battery) ?? 0) > 0;
}

/**
 * Whether the return of power counts after the automatic switch-off (D3-PWR-033): only mains on or a
 * charge above 2 %.
 *
 * @param battery - What the slot holds.
 * @param mains - Whether mains is on.
 * @returns `true` when the device may restart by itself.
 */
export function powerReturnedAfterDepletion(battery: BatteryContent, mains: boolean): boolean {
  return mains || (chargeOf(battery) ?? 0) > DEPLETED_MAX_PERCENT;
}

/**
 * The `Low Battery` condition (D3-PWR-044): mains off, a battery present, a charge above 2 % and up to 10 %.
 *
 * @param battery - What the slot holds.
 * @param mains - Whether mains is on.
 * @returns `true` while the condition holds.
 */
export function lowBatteryHolds(battery: BatteryContent, mains: boolean): boolean {
  const charge = chargeOf(battery);
  return (
    !mains &&
    charge !== undefined &&
    charge > DEPLETED_MAX_PERCENT &&
    charge <= LOW_BATTERY_MAX_PERCENT
  );
}

/**
 * The depleted condition (D3-PWR-045): mains off, a battery present, a charge above 0 % and up to 2 %.
 *
 * @param battery - What the slot holds.
 * @param mains - Whether mains is on.
 * @returns `true` while the condition holds.
 */
export function depletedHolds(battery: BatteryContent, mains: boolean): boolean {
  const charge = chargeOf(battery);
  return !mains && charge !== undefined && charge > 0 && charge <= DEPLETED_MAX_PERCENT;
}

/**
 * The `No Battery` condition (D3-PWR-048): no battery in the slot.
 *
 * @param battery - What the slot holds.
 * @returns `true` for an empty slot.
 */
export function noBatteryHolds(battery: BatteryContent): boolean {
  return battery === "absent";
}

/**
 * The battery symbol state by the charge only (D3-PWR-043): `absent`, `empty` up to 10 %, then one
 * level per 20 % up to `level5` above 80 %.
 *
 * @param battery - What the slot holds.
 * @returns The symbol state.
 */
export function batterySymbolOf(battery: BatteryContent): BatterySymbol {
  const charge = chargeOf(battery);
  if (charge === undefined) {
    return "absent";
  }
  return SYMBOL_EDGES.find(([edge]) => charge <= edge)?.[1] ?? "level5";
}

/**
 * What the battery slot holds according to a `simulation.battery1` setting (D3-SET-040).
 *
 * @param setting - The setting of the profile.
 * @returns A charge in percent or `"absent"`.
 */
export function batteryOfSetting(
  setting: MonitorD3SetupProfile["simulation"]["battery1"],
): BatteryContent {
  return setting.kind === "absent" ? "absent" : setting.chargePercent;
}

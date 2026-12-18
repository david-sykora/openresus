import type { MonitorL15Battery } from "@openresus/protocol";

import { BATTERY_LOW_MAX_PERCENT, BATTERY_REPLACE_BELOW_PERCENT } from "../machine/constants.js";
import { BATTERY_TILE } from "./layout.js";

import type { WellNumber } from "../machine/battery.js";

/**
 * What a battery tile shows (L15-SCR-013, L15-SCR-071), worked out from the
 * content of the well and the power state.
 */

/** Flash period of the very-low bar: half on, half off (OQ-243). */
export const VERY_LOW_FLASH_MS = 1000;

/** A charged battery with up to four bars. */
export interface ChargedGlyph {
  readonly kind: "charged";
  readonly bars: number;
}

/** One pale yellow bar: 5 to 15 %. */
export interface LowGlyph {
  readonly kind: "low";
}

/** One red bar, flashing: below 5 %. */
export interface VeryLowGlyph {
  readonly kind: "veryLow";
  readonly lit: boolean;
}

/** A red body with a question mark. */
export interface UnrecognisedGlyph {
  readonly kind: "unrecognised";
}

/** A flat grey silhouette: no battery or a faulty one. */
export interface AbsentGlyph {
  readonly kind: "absent";
}

/** The symbol of the battery. */
export type BatteryGlyph = ChargedGlyph | LowGlyph | VeryLowGlyph | UnrecognisedGlyph | AbsentGlyph;

/** One battery tile. */
export interface BatteryTileView {
  readonly well: WellNumber;
  /** The well number is white on a black box: this battery is in use and the device is not on auxiliary power. */
  readonly boxed: boolean;
  readonly glyph: BatteryGlyph;
  /** The red bottom bar of a charging battery is lit at this instant (L15-SCR-071); `undefined` when not charging. */
  readonly chargingBar: boolean | undefined;
}

/** What the tile is worked out from. */
export interface BatteryTileInputs {
  readonly well: WellNumber;
  readonly battery: MonitorL15Battery;
  readonly inUse: WellNumber | undefined;
  readonly auxConnected: boolean;
  /** Whether the charging LED is lit now: the bar flashes in step with it (L15-SCR-071). */
  readonly chargingLit: boolean;
  /** Session clock time in milliseconds. */
  readonly nowMs: number;
}

/**
 * The symbol for a battery content.
 *
 * @param battery - The content of the well.
 * @param nowMs - Session clock time in milliseconds, for the flashing bar.
 * @returns Charged (up to four bars), low, very low, unrecognised or absent.
 */
export function glyphOf(battery: MonitorL15Battery, nowMs: number): BatteryGlyph {
  switch (battery.kind) {
    case "unrecognised":
      return { kind: "unrecognised" };
    case "faulty":
    case "absent":
      return { kind: "absent" };
    case "charged":
      break;
  }
  const percent = battery.chargePercent;
  if (percent < BATTERY_REPLACE_BELOW_PERCENT) {
    return { kind: "veryLow", lit: nowMs % VERY_LOW_FLASH_MS < VERY_LOW_FLASH_MS / 2 };
  }
  if (percent <= BATTERY_LOW_MAX_PERCENT) {
    return { kind: "low" };
  }
  return {
    kind: "charged",
    bars: Math.min(BATTERY_TILE.bars.count, Math.ceil(percent / BATTERY_TILE.percentPerBar)),
  };
}

/**
 * Works out one battery tile.
 *
 * @param inputs - The well, the power state and the time.
 * @returns The tile.
 */
export function batteryTileView(inputs: BatteryTileInputs): BatteryTileView {
  const { battery, well } = inputs;
  const charging = inputs.auxConnected && battery.kind === "charged" && battery.chargePercent < 100;
  return {
    well,
    boxed: inputs.inUse === well && !inputs.auxConnected,
    glyph: glyphOf(battery, inputs.nowMs),
    chargingBar: charging ? inputs.chargingLit : undefined,
  };
}

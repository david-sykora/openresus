import type { TranslationKey } from "@openresus/i18n";

import { entryOf } from "../lookup.js";

/** The CO2 sensor is ready this long after it is put on (C3-CO2-002, OQ-608). */
export const CO2_READY_MS = 5000;

/** The value is updated at least this often, also when no exhalation ends (C3-CO2-003, OQ-608). */
export const CO2_UPDATE_MS = 10_000;

/** The unit of the CO2 field, the curve label and the scale (C3-CO2-008). */
export type Co2Unit = "mmHg" | "kPa";

/** The units in the order of the unit row. */
export const CO2_UNITS: readonly Co2Unit[] = ["mmHg", "kPa"];

/** Sweep speeds of the capnogram in mm/s (C3-CO2-005). */
export const CO2_SPEEDS: readonly (3.13 | 6.25 | 12.5 | 25)[] = [3.13, 6.25, 12.5, 25];

/** A sweep speed of the capnogram. */
export type Co2Speed = (typeof CO2_SPEEDS)[number];

/** The position of a scale in the list `0 - 60`, `0 - 80`, `0 - 100`: it is kept when the unit changes (C3-CO2-008). */
export type ScaleIndex = 0 | 1 | 2;

/** The scales in order. */
export const SCALE_INDEXES: readonly ScaleIndex[] = [0, 1, 2];

/** The upper ends of the scales in mmHg (`co2.scaleMaxMmHg`, C3-CO2-005). */
const SCALE_MAX_MMHG: readonly (60 | 80 | 100)[] = [60, 80, 100];

/** The mid-scale labels in the unit: `30`, `40`, `50` and `4.0`, `5.3`, `6.7` (C3-CO2-005, OQ-609). */
const SCALE_MID: Readonly<Record<Co2Unit, readonly number[]>> = {
  mmHg: [30, 40, 50],
  kPa: [4, 5.3, 6.7],
};

const SCALE_ROW_KEYS: Readonly<Record<Co2Unit, readonly TranslationKey[]>> = {
  mmHg: [
    "device.monitorC3.menu.scale.s60",
    "device.monitorC3.menu.scale.s80",
    "device.monitorC3.menu.scale.s100",
  ],
  kPa: [
    "device.monitorC3.menu.scale.k80",
    "device.monitorC3.menu.scale.k107",
    "device.monitorC3.menu.scale.k133",
  ],
};

/**
 * The scale of a setup value.
 *
 * @param maxMmHg - `co2.scaleMaxMmHg`.
 * @returns The position in the list.
 */
export function scaleIndexOfMax(maxMmHg: 60 | 80 | 100): ScaleIndex {
  return SCALE_INDEXES.find((index) => SCALE_MAX_MMHG.at(index) === maxMmHg) ?? 0;
}

/**
 * The upper end of a scale in mmHg, the value the capnogram is plotted against.
 *
 * @param index - The scale.
 * @returns 60, 80 or 100.
 */
export function scaleMaxOf(index: ScaleIndex): number {
  return SCALE_MAX_MMHG.at(index) ?? 60;
}

/**
 * The mid-scale label of a scale as a number in the unit.
 *
 * @param unit - The unit.
 * @param index - The scale.
 * @returns For example 30 mmHg or 4.0 kPa.
 */
export function scaleMidOf(unit: Co2Unit, index: ScaleIndex): number {
  return entryOf(SCALE_MID, unit).at(index) ?? 30;
}

/**
 * The text of a scale in the scale row: `0 - 60` in mmHg, `0 - 8.0` in kPa (C3-CO2-007).
 *
 * @param unit - The unit.
 * @param index - The scale.
 * @returns The catalogue key.
 */
export function scaleRowKey(unit: Co2Unit, index: ScaleIndex): TranslationKey {
  return entryOf(SCALE_ROW_KEYS, unit).at(index) ?? "device.monitorC3.menu.scale.s60";
}

/** The displayed range of the CO2 value in mmHg: 1 to 100 (C3-CO2-003). */
export const CO2_RANGE_MMHG = { min: 1, max: 100 } as const;

/**
 * The CO2 value of the field in mmHg: the server `etco2`, rounded; the no-value bars outside 1 to
 * 100 mmHg or without a value (C3-CO2-003).
 *
 * @param etco2 - The server end-tidal CO2 in mmHg.
 * @returns The value, or `undefined` for the bars.
 */
export function co2FieldValue(etco2: number | null): number | undefined {
  if (etco2 === null) {
    return undefined;
  }
  const rounded = Math.round(etco2);
  return rounded >= CO2_RANGE_MMHG.min && rounded <= CO2_RANGE_MMHG.max ? rounded : undefined;
}

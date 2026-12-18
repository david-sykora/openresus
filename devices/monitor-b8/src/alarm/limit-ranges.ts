import { entryOf } from "../lookup.js";

import type { LimitField, LimitSetting } from "./alarm-settings.js";

/**
 * The ranges and steps of the alarm limits (B8-SET-200 to B8-SET-210, OQ-1228): the one table the
 * limit editing rules, the spinners of the menus and `Auto Limits` read. The setup profile schema of
 * the protocol is the source of truth; the test of this module checks every row against it, so the
 * table cannot drift (B8-ALM-186).
 */

/** The range of one limit: lowest and highest value, the step and the decimals shown. */
export interface LimitRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly decimals: 0 | 1;
}

const RATE_RANGE: LimitRange = { min: 30, max: 240, step: 5, decimals: 0 };
const PERCENT_RANGE: LimitRange = { min: 30, max: 100, step: 1, decimals: 0 };
const PRESSURE_RANGE: LimitRange = { min: 10, max: 250, step: 5, decimals: 0 };
const ETCO2_RANGE: LimitRange = { min: 1, max: 99, step: 1, decimals: 0 };
const RESPIRATION_RANGE: LimitRange = { min: 1, max: 60, step: 1, decimals: 0 };
const TEMPERATURE_RANGE: LimitRange = { min: 25, max: 45, step: 0.1, decimals: 1 };

/** The range of every parameter alarm (B8-SET-200 to B8-SET-210, OQ-1228). */
export const LIMIT_RANGES: Readonly<Record<LimitField, LimitRange>> = {
  hr: RATE_RANGE,
  hrCritical: RATE_RANGE,
  spo2: PERCENT_RANGE,
  spo2Critical: PERCENT_RANGE,
  prSpo2: RATE_RANGE,
  nibpSys: PRESSURE_RANGE,
  nibpMean: PRESSURE_RANGE,
  nibpDia: PRESSURE_RANGE,
  etco2: ETCO2_RANGE,
  rrCo2: RESPIRATION_RANGE,
  t1: TEMPERATURE_RANGE,
};

/** The parameter alarms in the order of the bars of `Alarm Limits` (B8-ALM-162, OQ-1247). */
export const LIMIT_FIELDS: readonly LimitField[] = [
  "hr",
  "hrCritical",
  "spo2",
  "spo2Critical",
  "prSpo2",
  "nibpSys",
  "nibpMean",
  "nibpDia",
  "etco2",
  "rrCo2",
  "t1",
];

/** The side of a limit pair: the upper (high) or the lower (low) limit. */
export type LimitSide = "high" | "low";

/** A limit value as stored: a number, or `off`. */
export type LimitValue = LimitSetting["high"];

/**
 * The range of a parameter alarm.
 *
 * @param field - The parameter alarm.
 * @returns Its range.
 */
export function rangeOf(field: LimitField): LimitRange {
  return entryOf(LIMIT_RANGES, field);
}

/** The step number of a value: `(value - min) / step`, rounded (a decimal step never drifts). */
function tickOf(range: LimitRange, value: number): number {
  return Math.round((value - range.min) / range.step);
}

/** The value of a step number, as a number with the decimals of the range. */
function valueOfTick(range: LimitRange, tick: number): number {
  return Number((range.min + tick * range.step).toFixed(range.decimals));
}

/**
 * The number of steps of a range: every value from the lowest to the highest.
 *
 * @param range - The range.
 * @returns The count of values.
 */
export function valueCountOf(range: LimitRange): number {
  return tickOf(range, range.max) + 1;
}

/**
 * Every value of a range, lowest first.
 *
 * @param range - The range.
 * @returns The values.
 */
export function valuesOfRange(range: LimitRange): readonly number[] {
  return Array.from({ length: valueCountOf(range) }, (_unused, tick) => valueOfTick(range, tick));
}

/**
 * The value one step away, `undefined` at the end of the range.
 *
 * @param range - The range.
 * @param value - A value of the range.
 * @param delta - `1` up, `-1` down.
 * @returns The next value, or `undefined` outside the range.
 */
export function neighbourValue(
  range: LimitRange,
  value: number,
  delta: -1 | 1,
): number | undefined {
  const tick = tickOf(range, value) + delta;
  return tick < 0 || tick >= valueCountOf(range) ? undefined : valueOfTick(range, tick);
}

/**
 * Rounds a computed limit to the nearest step and clamps it to the range (B8-ALM-192).
 *
 * @param range - The range.
 * @param raw - The computed value.
 * @returns A value of the range.
 */
export function roundToRange(range: LimitRange, raw: number): number {
  const tick = Math.min(Math.max(tickOf(range, raw), 0), valueCountOf(range) - 1);
  return valueOfTick(range, tick);
}

/**
 * The text of a limit as the spinners and bars show it: the number with its decimals, or `OFF`.
 *
 * @param range - The range.
 * @param value - The limit.
 * @param offText - The text of `off`.
 * @returns The text.
 */
export function limitText(range: LimitRange, value: LimitValue, offText: string): string {
  return value === "off" ? offText : value.toFixed(range.decimals);
}

/**
 * The index of a limit in the list of its spinner: a high limit lists the values and `OFF` last,
 * a low limit `OFF` first and then the values (B8-ALM-186, OQ-1229).
 *
 * @param range - The range.
 * @param side - The side of the limit.
 * @param value - The limit.
 * @returns The index.
 */
export function spinnerIndexOf(range: LimitRange, side: LimitSide, value: LimitValue): number {
  const count = valueCountOf(range);
  if (value === "off") {
    return side === "high" ? count : 0;
  }
  return tickOf(range, value) + (side === "high" ? 0 : 1);
}

/**
 * The limit at an index of the list of its spinner; `undefined` for an index outside the list.
 *
 * @param range - The range.
 * @param side - The side of the limit.
 * @param index - The index.
 * @returns The limit.
 */
export function limitAtIndex(
  range: LimitRange,
  side: LimitSide,
  index: number,
): LimitValue | undefined {
  const count = valueCountOf(range);
  if (index < 0 || index > count) {
    return undefined;
  }
  if (side === "high") {
    return index === count ? "off" : valueOfTick(range, index);
  }
  return index === 0 ? "off" : valueOfTick(range, index - 1);
}

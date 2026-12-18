import { z } from "zod";

import { steppedInt } from "./setup-values.js";

/**
 * The alarm limits of the setup profile (C3-SET-136 to C3-SET-154). The alarm system is deferred;
 * the limits are printed in the parameter fields. Each limit is a value or `off`, and a lower
 * limit stays below its upper limit.
 */

/** The schema of one limit. */
type LimitSchema = z.ZodUnion<[z.ZodLiteral<"off">, z.ZodInt]>;

/** One limit as it is stored: a number, or `off` (shown as `--`). */
export type Limit = number | "off";

/**
 * A lower and an upper limit. A mapped type, so that the profile stays assignable to JSON where
 * the server stores it.
 */
export type LimitPair = Readonly<Record<"low" | "high", Limit>>;

/** One limit: a stepped value within its range, or `off` (shown as `--`). */
function limit(min: number, max: number, step: number): LimitSchema {
  return z.union([z.literal("off"), steppedInt(min, max, step)]);
}

/** Message of a pair of limits whose lower limit is not below the upper one. */
const ORDER_MESSAGE = "The lower limit must stay below the upper limit";

/** Whether two limits are in order: either one is `off`, or the lower is below the upper. */
function inOrder(low: Limit, high: Limit): boolean {
  return low === "off" || high === "off" || low < high;
}

/** A lower and an upper limit (HR, PR, CO2, RR). */
function limitPair(low: LimitSchema, high: LimitSchema): z.ZodType<LimitPair> {
  return z
    .strictObject({ low, high })
    .refine((pair) => inOrder(pair.low, pair.high), { message: ORDER_MESSAGE, path: ["low"] });
}

/** HR limits in 1/min: low 25 to 150, high 70 to 250, step 5 (C3-SET-136). */
export const HrLimitsSchema = limitPair(limit(25, 150, 5), limit(70, 250, 5));

/** SpO2 limits in percent: low 65 to 98, high 90 to 99, step 1 (C3-SET-137). */
export const Spo2LimitsSchema = limitPair(limit(65, 98, 1), limit(90, 99, 1));

/** PR limits in 1/min: low 25 to 100, high 70 to 235, step 5 (C3-SET-138). */
export const PrLimitsSchema = limitPair(limit(25, 100, 5), limit(70, 235, 5));

/** CO2 limits in mmHg: low 10 to 80, high 15 to 100, step 1 (C3-SET-139). */
export const Co2LimitsSchema = limitPair(limit(10, 80, 1), limit(15, 100, 1));

/** RR limits in 1/min: low 5 to 40, high 15 to 80, step 1 (C3-SET-153). */
export const RrLimitsSchema = limitPair(limit(5, 40, 1), limit(15, 80, 1));

/** NIBP limits in mmHg: systolic low 50 to 150, high 100 to 250; diastolic low 10 to 80, high 50 to 120; step 5 (C3-SET-154). */
export const NibpLimitsSchema = z
  .strictObject({
    systolicLow: limit(50, 150, 5),
    systolicHigh: limit(100, 250, 5),
    diastolicLow: limit(10, 80, 5),
    diastolicHigh: limit(50, 120, 5),
  })
  .refine((limits) => inOrder(limits.systolicLow, limits.systolicHigh), {
    message: ORDER_MESSAGE,
    path: ["systolicLow"],
  })
  .refine((limits) => inOrder(limits.diastolicLow, limits.diastolicHigh), {
    message: ORDER_MESSAGE,
    path: ["diastolicLow"],
  });

/** The alarm limits of every parameter field (`Alarms - Limits`; look only). */
export const AlarmsSetupSchema = z.strictObject({
  /** HR limits in 1/min (C3-SET-136). */
  hrLimitsPerMin: HrLimitsSchema,
  /** SpO2 limits in percent (C3-SET-137). */
  spo2LimitsPercent: Spo2LimitsSchema,
  /** PR limits in 1/min (C3-SET-138). */
  prLimitsPerMin: PrLimitsSchema,
  /** CO2 limits in mmHg (C3-SET-139); printed in kPa when the CO2 unit is kPa. */
  co2LimitsMmHg: Co2LimitsSchema,
  /** RR limits in 1/min (C3-SET-153). */
  rrLimitsPerMin: RrLimitsSchema,
  /** NIBP limits in mmHg (C3-SET-154). */
  nibpLimitsMmHg: NibpLimitsSchema,
});

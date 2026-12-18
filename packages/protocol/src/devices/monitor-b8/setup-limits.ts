import { z } from "zod";

import { steppedInt, steppedNumber } from "./setup-values.js";

/**
 * The alarm limit objects of the setup profile (B8-SET-200 to B8-SET-210, B8-ALM-186,
 * B8-ALM-187). A limit object is `{ enabled, high, low }`; each limit is a stepped number or
 * `off`, and a numeric low limit stays below a numeric high limit.
 */

/** One limit as it is stored: a number, or `off`. */
export type LimitValue = number | "off";

/** The shape of every limit object; its inferred type is a plain object, so a profile stays assignable to JSON. */
const LimitObjectSchema = z.strictObject({
  /** Whether the alarm is on. */
  enabled: z.boolean(),
  /** The upper limit, or `off`. */
  high: z.union([z.literal("off"), z.number()]),
  /** The lower limit, or `off`. */
  low: z.union([z.literal("off"), z.number()]),
});

/** The limits of one alarm: whether it is on and its upper and lower limit. */
export type AlarmLimits = z.infer<typeof LimitObjectSchema>;

/** Message of a limit object whose lower limit is not below the upper one. */
const ORDER_MESSAGE = "The lower limit must stay below the upper limit";

/** Message of a critical limit that lies inside its basic limit. */
export const CRITICAL_OUTSIDE_MESSAGE = "A critical limit must stay outside its basic limit";

/** Whether two limits are in order: either one is `off`, or the lower is below the upper. */
function inOrder(low: LimitValue, high: LimitValue): boolean {
  return low === "off" || high === "off" || low < high;
}

/**
 * One limit: a stepped value within its range, or `off`.
 *
 * @param base - The schema of a number of the range.
 */
function limit(base: z.ZodNumber): z.ZodType<LimitValue> {
  return z.union([z.literal("off"), base]);
}

/**
 * The limit object of one alarm.
 *
 * @param base - The schema of a number of the range of the alarm.
 * @returns A strict object schema that also checks the order of the two limits.
 */
function alarmLimits(base: z.ZodNumber): z.ZodType<AlarmLimits> {
  const value = limit(base);
  return LimitObjectSchema.extend({ high: value, low: value }).refine(
    (limits) => inOrder(limits.low, limits.high),
    {
      message: ORDER_MESSAGE,
      path: ["low"],
    },
  );
}

/** HR limits in 1/min: 30 to 240, step 5 (B8-SET-200, B8-SET-201, OQ-1228). */
export const HrLimitsSchema = alarmLimits(steppedInt(30, 240, 5));

/** SpO2 limits in percent: 30 to 100, step 1 (B8-SET-202, B8-SET-203, OQ-1228). */
export const Spo2LimitsSchema = alarmLimits(steppedInt(30, 100, 1));

/** PR limits in 1/min: 30 to 240, step 5 (B8-SET-204, OQ-1228). */
export const PrLimitsSchema = alarmLimits(steppedInt(30, 240, 5));

/** NIBP limits in mmHg: 10 to 250, step 5 (B8-SET-205 to B8-SET-207, OQ-1228). */
export const NibpLimitsSchema = alarmLimits(steppedInt(10, 250, 5));

/** EtCO2 limits in mmHg: 1 to 99, step 1 (B8-SET-208, OQ-1228). */
export const Etco2LimitsSchema = alarmLimits(steppedInt(1, 99, 1));

/** RR (CO2) limits in 1/min: 1 to 60, step 1 (B8-SET-209, OQ-1228). */
export const RrLimitsSchema = alarmLimits(steppedInt(1, 60, 1));

/** Temperature limits in degrees Celsius: 25.0 to 45.0, step 0.1 (B8-SET-210, OQ-1228). */
export const TemperatureLimitsSchema = alarmLimits(steppedNumber(25, 45, 0.1));

/**
 * Whether a critical limit object lies outside its basic one (B8-ALM-187, OQ-1420): a numeric
 * critical low limit is at most the basic low limit and a numeric critical high limit at least
 * the basic high limit. `off` on either side is always allowed, and equal limits are allowed.
 *
 * @param basic - The limits of the basic alarm.
 * @param critical - The limits of the critical alarm.
 */
export function criticalOutsideBasic(basic: AlarmLimits, critical: AlarmLimits): boolean {
  const lowOutside = basic.low === "off" || critical.low === "off" || critical.low <= basic.low;
  const highOutside =
    basic.high === "off" || critical.high === "off" || critical.high >= basic.high;
  return lowOutside && highOutside;
}

/** One limit of an alarm: a number, or `"off"` for a limit that never triggers. */
export type AlarmLimit = number | "off";

/** The two limits of one alarm. */
export interface AlarmLimits {
  readonly low: AlarmLimit;
  readonly high: AlarmLimit;
}

/** The side of the limits a value violates. */
export type LimitSide = "high" | "low";

/**
 * Checks a value against a low and a high limit: `"high"` while the value is equal to or
 * above a numeric high limit, `"low"` while it is equal to or below a numeric low limit. A limit
 * that is `"off"` never triggers, and a value that is not displayed (`undefined`) never triggers.
 * There is no hysteresis. A value that violates both (crossed limits) counts as `"high"`.
 *
 * @param value - The displayed value, or `undefined` when none is displayed.
 * @param limits - The low and the high limit.
 * @returns The violated side, or `undefined` while the value is strictly inside the limits.
 */
export function limitViolation(
  value: number | undefined,
  limits: AlarmLimits,
): LimitSide | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (limits.high !== "off" && value >= limits.high) {
    return "high";
  }
  return limits.low !== "off" && value <= limits.low ? "low" : undefined;
}

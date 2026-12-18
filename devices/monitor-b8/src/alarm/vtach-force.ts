import { instanceOf } from "@openresus/device-sdk/alarms";
import type { AlarmSetState } from "@openresus/device-sdk/alarms";

import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmSettings } from "./alarm-settings.js";

/** `V Tach` below high becomes high after it has been active for more than this long (B8-ALM-148). */
export const VTACH_FORCE_AFTER_MS = 30_000;

/** ... and while the HR is above this value in /min (B8-ALM-148). */
export const VTACH_FORCE_HR_PER_MIN = 150;

/** The wake-up is one millisecond after the boundary, because the rule says "more than 30 s" (OQ-1468). */
const BOUNDARY_MS = 1;

function runs(set: AlarmSetState): number | undefined {
  const instance = instanceOf(set, "vtach");
  return instance?.status === "active" || instance?.status === "acknowledged"
    ? instance.activeSinceMs
    : undefined;
}

/**
 * Whether `V Tach` is forced to high priority (B8-ALM-148, OQ-1468): it has been active (or
 * acknowledged) for more than 30 s, the displayed HR is above the HR high limit and above 150 /min.
 * A limit that is `OFF` is never exceeded. The rule is evaluated at every evaluation, so the
 * priority returns to the set one as soon as one condition stops holding.
 *
 * @param set - The alarms before this evaluation.
 * @param settings - The alarm settings in force.
 * @param facts - The facts of the moment.
 * @param nowMs - The time of the clock.
 * @returns `true` while `V Tach` is high by this rule.
 */
export function vtachForced(
  set: AlarmSetState,
  settings: AlarmSettings,
  facts: AlarmFacts,
  nowMs: number,
): boolean {
  const since = runs(set);
  const limit = settings.hr.high;
  return (
    since !== undefined &&
    nowMs - since > VTACH_FORCE_AFTER_MS &&
    facts.hr !== undefined &&
    limit !== "off" &&
    facts.hr > limit &&
    facts.hr > VTACH_FORCE_HR_PER_MIN
  );
}

/**
 * The time at which the 30 s of a `V Tach` below high have passed, so that the alarms are evaluated
 * then (the rule is evaluated by the machine at that time).
 *
 * @param set - The alarms.
 * @returns A clock time, or `undefined` while `V Tach` is not running or is high already.
 */
export function vtachForceDueMs(set: AlarmSetState): number | undefined {
  const since = runs(set);
  return since === undefined || instanceOf(set, "vtach")?.priority === "high"
    ? undefined
    : since + VTACH_FORCE_AFTER_MS + BOUNDARY_MS;
}

import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { limitSettingOf, withLimitSetting } from "./alarm-settings.js";
import { displayedValueOf } from "./displayed-values.js";
import { LIMIT_FIELDS, neighbourValue, rangeOf, roundToRange } from "./limit-ranges.js";

import type { LimitField, LimitSetting } from "./alarm-settings.js";
import type { DisplayedValues } from "./displayed-values.js";
import type { LimitRange, LimitValue } from "./limit-ranges.js";

/**
 * `Auto Limits` (B8-ALM-190 to B8-ALM-192, OQ-1254): new limits from the displayed values for every
 * parameter alarm that is on and has a displayed value. The formulas are data, the result of each is
 * rounded to the step of its range and clamped to it, and a critical limit never stays inside its
 * basic limit.
 */

/** How the high and the low limit follow from a value (B8-ALM-191). */
interface Formula {
  readonly high: (value: number) => number;
  readonly low: (value: number) => number;
}

/** EtCO2 ± 1 % of 760 mmHg, rounded to the step, is ± 8 mmHg (OQ-1254). */
export const ETCO2_OFFSET_MMHG = 8;

const RATE: Formula = { high: (value) => value * 1.25, low: (value) => value * 0.75 };
const CRITICAL_RATE: Formula = {
  high: (value) => value * 1.4375,
  low: (value) => value * 0.5625,
};
const PRESSURE: Formula = {
  high: (value) => value * 1.25 + 10,
  low: (value) => value * 0.75 - 10,
};

/** Plus and minus the same amount. */
function around(offset: number): Formula {
  return { high: (value) => value + offset, low: (value) => value - offset };
}

/** The formula of every parameter alarm (B8-ALM-191). */
const FORMULAS: Readonly<Record<LimitField, Formula>> = {
  hr: RATE,
  hrCritical: CRITICAL_RATE,
  spo2: around(5),
  spo2Critical: around(15),
  prSpo2: RATE,
  nibpSys: PRESSURE,
  nibpMean: PRESSURE,
  nibpDia: PRESSURE,
  etco2: around(ETCO2_OFFSET_MMHG),
  rrCo2: { high: (value) => value * 1.25 + 2, low: (value) => value * 0.75 - 2 },
  t1: around(1),
};

/** A limit that is `off` stays `off`; a number is replaced by the rounded result (B8-ALM-190, B8-ALM-192). */
function newLimit(range: LimitRange, current: LimitValue, raw: number): LimitValue {
  return current === "off" ? "off" : roundToRange(range, raw);
}

/** The two limits of one alarm. */
interface LimitPair {
  readonly high: LimitValue;
  readonly low: LimitValue;
}

/**
 * Keeps the low limit below the high limit when both clamped to the same end of the range: the high
 * limit moves one step up, or the low limit one step down at the top of the range.
 */
function ordered(range: LimitRange, pair: LimitPair): LimitPair {
  if (pair.low === "off" || pair.high === "off" || pair.low < pair.high) {
    return pair;
  }
  const above = neighbourValue(range, pair.low, 1);
  return above === undefined
    ? { ...pair, low: neighbourValue(range, pair.high, -1) ?? pair.low }
    : { ...pair, high: above };
}

/** The limits of an alarm that is on and has a value; the other alarms are not asked for (B8-ALM-190). */
function autoLimitsOf(field: LimitField, current: LimitSetting, value: number): LimitPair {
  const range = rangeOf(field);
  const formula = entryOf(FORMULAS, field);
  return ordered(range, {
    low: newLimit(range, current.low, formula.low(value)),
    high: newLimit(range, current.high, formula.high(value)),
  });
}

/** The high limit of a basic alarm after its critical limit: a critical limit below it takes it along (B8-ALM-187). */
function pulledHigh(basic: LimitValue, critical: LimitValue): LimitValue {
  return basic !== "off" && critical !== "off" && critical < basic ? critical : basic;
}

/** The low limit of a basic alarm after its critical limit: a critical limit above it takes it along (B8-ALM-187). */
function pulledLow(basic: LimitValue, critical: LimitValue): LimitValue {
  return basic !== "off" && critical !== "off" && critical > basic ? critical : basic;
}

/** A critical limit that lies inside its basic limit moves the basic limit (B8-ALM-187, B8-ALM-192). */
function reconciled(
  settings: MonitorB8SetupProfile,
  basic: LimitField,
  critical: LimitField,
): MonitorB8SetupProfile {
  const basicLimits = limitSettingOf(settings, basic);
  const criticalLimits = limitSettingOf(settings, critical);
  const high = pulledHigh(basicLimits.high, criticalLimits.high);
  const low = pulledLow(basicLimits.low, criticalLimits.low);
  const keepsOrder = low === "off" || high === "off" || low < high;
  const moved = high !== basicLimits.high || low !== basicLimits.low;
  return keepsOrder && moved ? withLimitSetting(settings, basic, { high, low }) : settings;
}

/**
 * `Auto Limits` (B8-ALM-190 to B8-ALM-192): every parameter alarm that is on and has a displayed
 * value gets limits from its formula; an alarm that is off or without a value keeps its limits, and
 * a limit that is `off` stays `off`. The on/off states do not change.
 *
 * @param settings - The settings in force.
 * @param values - The displayed values (HR and PR as their 10 s average).
 * @returns The new settings; the same object when no alarm changed.
 */
export function applyAutoLimits(
  settings: MonitorB8SetupProfile,
  values: DisplayedValues,
): MonitorB8SetupProfile {
  const formed = LIMIT_FIELDS.reduce((current, field) => {
    const limits = limitSettingOf(current, field);
    const value = displayedValueOf(values, field);
    return limits.enabled && value !== undefined
      ? withLimitSetting(current, field, autoLimitsOf(field, limits, value))
      : current;
  }, settings);
  return reconciled(reconciled(formed, "hr", "hrCritical"), "spo2", "spo2Critical");
}

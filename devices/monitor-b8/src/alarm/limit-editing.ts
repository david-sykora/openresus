import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { limitSettingOf, withLimitSetting } from "./alarm-settings.js";
import { neighbourValue, rangeOf } from "./limit-ranges.js";

import type { LimitField, LimitSetting } from "./alarm-settings.js";
import type { LimitSide, LimitValue } from "./limit-ranges.js";

/**
 * The rules of editing one limit (B8-ALM-186, B8-ALM-187): the step, the range with `OFF` one step
 * beyond its end, the order of the two limits of an alarm and the position of a critical limit
 * outside its basic limit. Pure functions of the settings; the menus call them for every arrow press
 * and knob detent.
 */

/** The critical alarm of each basic alarm (B8-SET-201, B8-SET-203). */
const CRITICAL_OF: Readonly<Record<LimitField, LimitField | undefined>> = {
  hr: "hrCritical",
  hrCritical: undefined,
  spo2: "spo2Critical",
  spo2Critical: undefined,
  prSpo2: undefined,
  nibpSys: undefined,
  nibpMean: undefined,
  nibpDia: undefined,
  etco2: undefined,
  rrCo2: undefined,
  t1: undefined,
};

/** The basic alarm of each critical alarm. */
const BASIC_OF: Readonly<Record<LimitField, LimitField | undefined>> = {
  hr: undefined,
  hrCritical: "hr",
  spo2: undefined,
  spo2Critical: "spo2",
  prSpo2: undefined,
  nibpSys: undefined,
  nibpMean: undefined,
  nibpDia: undefined,
  etco2: undefined,
  rrCo2: undefined,
  t1: undefined,
};

/** One limit of a limit setting. */
function limitOfSide(limits: LimitSetting, side: LimitSide): LimitValue {
  return side === "high" ? limits.high : limits.low;
}

/**
 * The limit one step away from a limit (B8-ALM-186, OQ-1229): inside the range one step; a high
 * limit one step above the top and a low limit one step below the bottom is `off`, and from `off`
 * one step back leads to the end of the range; every other move off the range is `undefined`.
 *
 * @param field - The parameter alarm.
 * @param side - The limit.
 * @param current - Its value.
 * @param delta - `1` for the up arrow, `-1` for the down arrow.
 * @returns The next value, or `undefined` when the arrow does nothing.
 */
export function nextLimit(
  field: LimitField,
  side: LimitSide,
  current: LimitValue,
  delta: -1 | 1,
): LimitValue | undefined {
  const range = rangeOf(field);
  const towardsOff = side === "high" ? 1 : -1;
  if (current === "off") {
    return delta === towardsOff ? undefined : side === "high" ? range.max : range.min;
  }
  const next = neighbourValue(range, current, delta);
  return next ?? (delta === towardsOff ? "off" : undefined);
}

/** Whether a low limit stays below a high limit: either is `off`, or the low one is lower (B8-ALM-186). */
function inOrder(low: LimitValue, high: LimitValue): boolean {
  return low === "off" || high === "off" || low < high;
}

/** The change of one limit of a limit setting. */
function changeOf(side: LimitSide, value: LimitValue): Partial<LimitSetting> {
  return side === "high" ? { high: value } : { low: value };
}

/** The basic limit after a critical limit moved inside it: the basic limit moves with it (B8-ALM-187). */
interface Push {
  readonly field: LimitField;
  readonly change: Partial<LimitSetting>;
}

/**
 * Whether a basic limit may take a value: it never lies beyond its critical limit, `off` included
 * while the critical limit is a number (B8-ALM-187).
 */
function basicMayTake(
  settings: MonitorB8SetupProfile,
  field: LimitField,
  side: LimitSide,
  value: LimitValue,
): boolean {
  const criticalField = entryOf(CRITICAL_OF, field);
  if (criticalField === undefined) {
    return true;
  }
  const critical = limitOfSide(limitSettingOf(settings, criticalField), side);
  if (critical === "off") {
    return true;
  }
  if (value === "off") {
    return false;
  }
  return side === "high" ? value <= critical : value >= critical;
}

/**
 * The move of a basic limit that a critical limit needs: a numeric critical limit that moves inside
 * the basic one takes the basic limit with it (B8-ALM-187).
 */
function pushOf(
  settings: MonitorB8SetupProfile,
  field: LimitField,
  side: LimitSide,
  value: LimitValue,
): Push | undefined {
  const basicField = entryOf(BASIC_OF, field);
  if (basicField === undefined || value === "off") {
    return undefined;
  }
  const basic = limitOfSide(limitSettingOf(settings, basicField), side);
  if (basic === "off") {
    return undefined;
  }
  const inside = side === "high" ? value < basic : value > basic;
  return inside ? { field: basicField, change: changeOf(side, value) } : undefined;
}

/** Whether the pushed basic limit still keeps its two limits in order. */
function pushKeepsOrder(settings: MonitorB8SetupProfile, push: Push): boolean {
  const basic = { ...limitSettingOf(settings, push.field), ...push.change };
  return inOrder(basic.low, basic.high);
}

/**
 * Sets one limit of an alarm to a value if the rules allow it (B8-ALM-186, B8-ALM-187): the low limit
 * stays below the high limit, a basic limit stays inside its critical limit, and a critical limit
 * that moves inside its basic limit moves the basic limit with it. When a rule forbids the value
 * the settings come back unchanged (the same object), so the arrow does nothing.
 *
 * @param settings - The settings in force.
 * @param field - The parameter alarm.
 * @param side - The limit.
 * @param value - The new value.
 * @returns The new settings, or `settings` itself.
 */
export function setLimit(
  settings: MonitorB8SetupProfile,
  field: LimitField,
  side: LimitSide,
  value: LimitValue,
): MonitorB8SetupProfile {
  const current = limitSettingOf(settings, field);
  const next = { ...current, ...changeOf(side, value) };
  if (limitOfSide(current, side) === value || !inOrder(next.low, next.high)) {
    return settings;
  }
  if (!basicMayTake(settings, field, side, value)) {
    return settings;
  }
  const push = pushOf(settings, field, side, value);
  if (push !== undefined && !pushKeepsOrder(settings, push)) {
    return settings;
  }
  const moved = withLimitSetting(settings, field, changeOf(side, value));
  return push === undefined ? moved : withLimitSetting(moved, push.field, push.change);
}

/**
 * One arrow press or knob detent on a limit (B8-ALM-186).
 *
 * @param settings - The settings in force.
 * @param field - The parameter alarm.
 * @param side - The limit.
 * @param delta - `1` up arrow, `-1` down arrow.
 * @returns The new settings, or `settings` itself when the arrow does nothing.
 */
export function stepLimit(
  settings: MonitorB8SetupProfile,
  field: LimitField,
  side: LimitSide,
  delta: -1 | 1,
): MonitorB8SetupProfile {
  const next = nextLimit(field, side, limitOfSide(limitSettingOf(settings, field), side), delta);
  return next === undefined ? settings : setLimit(settings, field, side, next);
}

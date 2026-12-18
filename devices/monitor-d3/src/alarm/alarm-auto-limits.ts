import { entryOf } from "../lookup.js";
import { limitsOf, initialAlarmSettings } from "./alarm-settings.js";
import { ruleOf } from "./alarm-table.js";

import type { ParaRowId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmSettings, CategoryName, LimitValues, ProfileAlarms } from "./alarm-settings.js";

/** The displayed value of a row and the range in which `Auto Limits` takes it (D3-ALM-200 to D3-ALM-205). */
interface AutoRange {
  readonly min: number;
  readonly max: number;
}

/** The range `Auto Limits` accepts for each rate row (35 to 240 bpm, D3-ALM-201). */
const RATE_AUTO: AutoRange = { min: 35, max: 240 };

/** The NIBP auto ranges by category (D3-ALM-202). */
const NIBP_AUTO: Readonly<
  Record<"nibpSys" | "nibpMean" | "nibpDia", Readonly<Record<CategoryName, AutoRange>>>
> = {
  nibpSys: { adult: { min: 45, max: 270 }, pediatric: { min: 45, max: 185 } },
  nibpDia: { adult: { min: 25, max: 225 }, pediatric: { min: 25, max: 150 } },
  nibpMean: { adult: { min: 30, max: 245 }, pediatric: { min: 30, max: 180 } },
};

/** The `awRR` auto range (D3-ALM-204). */
const AWRR_AUTO: AutoRange = { min: 6, max: 55 };

/** The limits `Auto Limits` wants before the rounding; `undefined` leaves the row as it is. */
interface Wanted {
  readonly low: number;
  readonly high: number;
}

function within(value: number, range: AutoRange): boolean {
  return value >= range.min && value <= range.max;
}

/** `HR` and `PR`: low = max(value x 0.8, 40), high = min(value x 1.25, 240) (D3-ALM-201). */
function rateWanted(value: number | undefined): Wanted | undefined {
  return value !== undefined && within(value, RATE_AUTO)
    ? { low: Math.max(value * 0.8, 40), high: Math.min(value * 1.25, 240) }
    : undefined;
}

/** `awRR`: low = max(value x 0.5, 6), high = min(value x 1.5, 30) (D3-ALM-204). */
function awrrWanted(value: number | undefined): Wanted | undefined {
  return value !== undefined && within(value, AWRR_AUTO)
    ? { low: Math.max(value * 0.5, 6), high: Math.min(value * 1.5, 30) }
    : undefined;
}

/** `EtCO2` in mmHg by bands (D3-ALM-203, OQ-2225). */
function etco2Wanted(value: number | undefined): Wanted | undefined {
  if (value === undefined || value < 32 || value > 48) {
    return undefined;
  }
  if (value < 35) {
    return { low: 29, high: 41 };
  }
  return value <= 45 ? { low: value - 6, high: value + 6 } : { low: 39, high: 51 };
}

/** The NIBP formulas (D3-ALM-202). */
const NIBP_FORMULA: Readonly<
  Record<"nibpSys" | "nibpMean" | "nibpDia", readonly [number, number, number, number]>
> = {
  nibpSys: [0.68, 10, 0.86, 38],
  nibpMean: [0.68, 8, 0.86, 35],
  nibpDia: [0.68, 6, 0.86, 32],
};

function nibpWanted(
  row: "nibpSys" | "nibpMean" | "nibpDia",
  value: number | undefined,
  category: CategoryName,
): Wanted | undefined {
  const [lowK, lowC, highK, highC] = entryOf(NIBP_FORMULA, row);
  return value !== undefined && within(value, entryOf(entryOf(NIBP_AUTO, row), category))
    ? { low: value * lowK + lowC, high: value * highK + highC }
    : undefined;
}

/** The displayed value of a row from the facts. */
function nibpValueOf(
  facts: AlarmFacts,
  row: "nibpSys" | "nibpMean" | "nibpDia",
): number | undefined {
  const { nibp } = facts;
  if (nibp === undefined) {
    return undefined;
  }
  return row === "nibpSys" ? nibp.systolic : row === "nibpMean" ? nibp.mean : nibp.diastolic;
}

/** What `Auto Limits` wants for a row, or `undefined` (`SpO2` and `FiCO2` take the profile limits, `Desat` stays). */
function wantedOf(row: ParaRowId, facts: AlarmFacts): Wanted | undefined {
  switch (row) {
    case "hr":
      return rateWanted(facts.hr);
    case "pr":
      return rateWanted(facts.pr);
    case "etco2":
      return etco2Wanted(facts.etco2);
    case "awrr":
      return awrrWanted(facts.awrr);
    case "nibpSys":
    case "nibpMean":
    case "nibpDia":
      return nibpWanted(row, nibpValueOf(facts, row), facts.category);
    case "spo2":
    case "fico2":
      return undefined;
  }
}

/** The limits rounded to whole numbers and kept inside the range and the gap of the row (D3-ALM-206). */
function clampedLimits(wanted: Wanted, row: ParaRowId, category: CategoryName): LimitValues {
  const rule = ruleOf(row, category);
  const low = Math.min(Math.max(Math.round(wanted.low), rule.lowMin), rule.highMax - rule.gap);
  const high = Math.min(Math.max(Math.round(wanted.high), low + rule.gap), rule.highMax);
  return { low, high };
}

/** A row with the limits of one category replaced. */
function withLimits(
  settings: AlarmSettings,
  row: ParaRowId,
  category: CategoryName,
  limits: LimitValues,
): AlarmSettings {
  const current = entryOf(settings.rows, row);
  const next = category === "adult" ? { ...current, adu: limits } : { ...current, ped: limits };
  return { ...settings, rows: { ...settings.rows, [row]: next } };
}

/**
 * `Auto Limits` (D3-ALM-200 to D3-ALM-206): new limits for each row of the open table whose
 * parameter has a displayed value inside the row's auto range; the other rows keep theirs; `On/Off`
 * and `Level` stay. `SpO2` and `FiCO2` take the profile limits of the category; `Desat` stays.
 *
 * @param settings - The alarm settings in force.
 * @param rows - The rows of the open table, all pages.
 * @param facts - The values 04 displays and the patient category.
 * @param profile - The group `alarms` of the profile in force.
 * @returns The new settings; the same object when nothing changes.
 */
export function withAutoLimits(
  settings: AlarmSettings,
  rows: readonly ParaRowId[],
  facts: AlarmFacts,
  profile: ProfileAlarms,
): AlarmSettings {
  const { category } = facts;
  const fresh = initialAlarmSettings(profile);
  return rows.reduce((current, row) => {
    if (row === "spo2" || row === "fico2") {
      const limits = limitsOf(fresh, row, category);
      const now = limitsOf(current, row, category);
      return limits.high === now.high && limits.low === now.low
        ? current
        : withLimits(current, row, category, limits);
    }
    const wanted = wantedOf(row, facts);
    return wanted === undefined
      ? current
      : withLimits(current, row, category, clampedLimits(wanted, row, category));
  }, settings);
}

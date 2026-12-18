import { entryOf } from "../lookup.js";
import { DESAT_MIN_PERCENT, categoryKeyOf, limitsOf } from "./alarm-settings.js";

import type { LimitSide, ParaRowId } from "./alarm-catalogue.js";
import type { AlarmSettings, CategoryName } from "./alarm-settings.js";

/** The rows of the `Para. Alarm` table: the nine alarm pairs and the `Desat` row of `SpO2 Desat` (D3-ALM-186, OQ-2223). */
export type TableRowId = ParaRowId | "desat";

/** Where the table was opened: `Alarm Setup` (all rows) or one of the parameter menus (its own rows). */
export type TableSource = "all" | "ecg" | "pr" | "spo2" | "nibp" | "co2";

/** The rows of each opening in the order of the table (D3-ALM-186). */
export const TABLE_ROWS: Readonly<Record<TableSource, readonly TableRowId[]>> = {
  all: ["hr", "pr", "spo2", "desat", "nibpSys", "nibpMean", "nibpDia", "etco2", "fico2", "awrr"],
  ecg: ["hr"],
  pr: ["pr"],
  spo2: ["spo2", "desat"],
  nibp: ["nibpSys", "nibpMean", "nibpDia"],
  co2: ["etco2", "fico2", "awrr"],
};

/** Two rows on a page (D3-ALM-187). */
export const ROWS_PER_PAGE = 2;

/** The range and the gap of the limits of one row and category (D3-SET-200 to D3-SET-209). */
export interface LimitRule {
  /** Lowest value of the lower limit. */
  readonly lowMin: number;
  /** Highest value of the upper limit. */
  readonly highMax: number;
  /** Smallest distance from the lower to the upper limit. */
  readonly gap: number;
}

const RATE: LimitRule = { lowMin: 15, highMax: 300, gap: 2 };
const SPO2: LimitRule = { lowMin: 50, highMax: 100, gap: 1 };
const ETCO2: LimitRule = { lowMin: 1, highMax: 99, gap: 2 };
const AWRR: LimitRule = { lowMin: 6, highMax: 100, gap: 2 };
/** `FiCO2` has a high limit only: 1 to 99 mmHg (D3-SET-208). */
const FICO2: LimitRule = { lowMin: 1, highMax: 99, gap: 0 };

/** The limit rules of the rows by category (D3-SET-200 to D3-SET-209, D3-ALM-190); the NIBP rows keep a gap of 5. */
const RULES: Readonly<Record<ParaRowId, Readonly<Record<"adu" | "ped", LimitRule>>>> = {
  hr: { adu: RATE, ped: RATE },
  pr: { adu: RATE, ped: RATE },
  spo2: { adu: SPO2, ped: SPO2 },
  nibpSys: {
    adu: { lowMin: 25, highMax: 290, gap: 5 },
    ped: { lowMin: 25, highMax: 240, gap: 5 },
  },
  nibpMean: {
    adu: { lowMin: 15, highMax: 260, gap: 5 },
    ped: { lowMin: 15, highMax: 215, gap: 5 },
  },
  nibpDia: {
    adu: { lowMin: 10, highMax: 250, gap: 5 },
    ped: { lowMin: 10, highMax: 200, gap: 5 },
  },
  etco2: { adu: ETCO2, ped: ETCO2 },
  fico2: { adu: FICO2, ped: FICO2 },
  awrr: { adu: AWRR, ped: AWRR },
};

/**
 * The rule of a row for a category.
 *
 * @param row - The row.
 * @param category - The patient category.
 * @returns The range and the gap.
 */
export function ruleOf(row: ParaRowId, category: CategoryName): LimitRule {
  return entryOf(entryOf(RULES, row), categoryKeyOf(category));
}

/** The lowest and the highest value a limit may take now. */
export interface LimitBounds {
  readonly min: number;
  readonly max: number;
}

/**
 * The values a limit may take now (D3-ALM-190): inside the range of its row and at least the gap
 * from the other limit; a detent that would cross it does nothing.
 *
 * @param settings - The alarm settings in force.
 * @param row - The row.
 * @param category - The patient category.
 * @param side - The limit.
 * @returns The lowest and the highest value.
 */
export function limitBoundsOf(
  settings: AlarmSettings,
  row: ParaRowId,
  category: CategoryName,
  side: LimitSide,
): LimitBounds {
  const rule = ruleOf(row, category);
  const { high, low } = limitsOf(settings, row, category);
  if (side === "high") {
    return { min: (low ?? rule.lowMin) + rule.gap, max: rule.highMax };
  }
  return { min: rule.lowMin, max: high - rule.gap };
}

/**
 * The values the desaturation limit may take (D3-ALM-044): 50 % up to one below the `SpO2` high limit.
 *
 * @param settings - The alarm settings in force.
 * @param category - The patient category.
 * @returns The lowest and the highest value.
 */
export function desatBoundsOf(settings: AlarmSettings, category: CategoryName): LimitBounds {
  return { min: DESAT_MIN_PERCENT, max: limitsOf(settings, "spo2", category).high - 1 };
}

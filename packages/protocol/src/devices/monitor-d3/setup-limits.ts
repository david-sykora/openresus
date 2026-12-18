import { z } from "zod";

import { D3PrioritySchema } from "./setup-values.js";

/**
 * The alarm limit rows of the setup profile (D3-SET-200 to D3-SET-209, 05 "Configuration"). A row
 * is `{ enabled, level, adu: { high, low }, ped: { high, low } }`; the limits of one patient
 * category stay inside the range of their row and keep the distance the row requires. FiCO2 has a
 * high limit only; the SpO2 desaturation limit is a pair of its own.
 */

/** The limits of one patient category: whole numbers in the unit of the row. */
const CategoryLimitsShape = z.strictObject({
  /** The upper limit. */
  high: z.int(),
  /** The lower limit. */
  low: z.int(),
});

/** The upper limit of one patient category of a row that has no lower limit (FiCO2). */
const HighOnlyLimitsShape = z.strictObject({
  /** The upper limit. */
  high: z.int(),
});

/** The levels of a row that offers two: `high` and `medium`. */
const HIGH_MEDIUM = z.enum(["high", "medium"]);

/** The limits of one patient category of a row with two limits. */
export type CategoryLimits = z.infer<typeof CategoryLimitsShape>;

/** The limits of one patient category of a row with a high limit only. */
export type HighOnlyLimits = z.infer<typeof HighOnlyLimitsShape>;

/** The shape of a row with two limits per category and the level set `high`, `medium`. */
const HighMediumRowShape = z.strictObject({
  enabled: z.boolean(),
  level: HIGH_MEDIUM,
  adu: CategoryLimitsShape,
  ped: CategoryLimitsShape,
});

/** The shape of a row with two limits per category and every level. */
const AnyLevelRowShape = z.strictObject({
  enabled: z.boolean(),
  level: D3PrioritySchema,
  adu: CategoryLimitsShape,
  ped: CategoryLimitsShape,
});

/** The shape of the FiCO2 row. */
const HighOnlyRowShape = z.strictObject({
  enabled: z.boolean(),
  level: HIGH_MEDIUM,
  adu: HighOnlyLimitsShape,
  ped: HighOnlyLimitsShape,
});

/** A limit row whose level is `high` or `medium`. */
export type HighMediumLimitRow = z.infer<typeof HighMediumRowShape>;

/** A limit row whose level is `high`, `medium` or `low` (the PR row). */
export type AnyLevelLimitRow = z.infer<typeof AnyLevelRowShape>;

/** The FiCO2 row: a level and a high limit per category. */
export type HighOnlyLimitRow = z.infer<typeof HighOnlyRowShape>;

/** The range rules of the limits of one patient category of a row. */
export interface CategoryRules {
  /** Lowest value of the lower limit. */
  readonly lowMin: number;
  /** Highest value of the upper limit. */
  readonly highMax: number;
  /** Smallest distance from the lower to the upper limit. */
  readonly gap: number;
}

/** Message of a pair whose limits are closer than the row allows. */
const GAP_MESSAGE = "The upper limit must keep the distance of the row above the lower limit";

/**
 * The limits of one patient category: both inside the range of the row, the upper at least `gap`
 * above the lower.
 *
 * @param rules - Range and distance of the row.
 * @returns A schema that rejects a pair outside the range or closer than the distance.
 */
export function categoryLimits(rules: CategoryRules): z.ZodType<CategoryLimits> {
  return z
    .strictObject({
      high: z
        .int()
        .min(rules.lowMin + rules.gap)
        .max(rules.highMax),
      low: z
        .int()
        .min(rules.lowMin)
        .max(rules.highMax - rules.gap),
    })
    .refine((limits) => limits.high - limits.low >= rules.gap, {
      message: GAP_MESSAGE,
      path: ["low"],
    });
}

/**
 * A limit row with a high and a low limit per category, whose level is `high` or `medium`.
 *
 * @param adu - Rules of the adult limits.
 * @param ped - Rules of the paediatric limits.
 */
export function highMediumRow(
  adu: CategoryRules,
  ped: CategoryRules,
): z.ZodType<HighMediumLimitRow> {
  return HighMediumRowShape.extend({ adu: categoryLimits(adu), ped: categoryLimits(ped) });
}

/**
 * A limit row with a high and a low limit per category, whose level is `high`, `medium` or `low`.
 *
 * @param rules - Rules of the limits of both categories.
 */
export function anyLevelRow(rules: CategoryRules): z.ZodType<AnyLevelLimitRow> {
  return AnyLevelRowShape.extend({ adu: categoryLimits(rules), ped: categoryLimits(rules) });
}

/**
 * The FiCO2 row: a level and a high limit of 1 to `highMax` per category.
 *
 * @param highMax - Highest value of the high limit.
 */
export function highOnlyRow(highMax: number): z.ZodType<HighOnlyLimitRow> {
  const limits = z.strictObject({ high: z.int().min(1).max(highMax) });
  return HighOnlyRowShape.extend({ adu: limits, ped: limits });
}

/** The range rules of the heart rate and pulse rate rows in 1/min (D3-SET-200, D3-SET-201). */
export const RATE_RULES: CategoryRules = { lowMin: 15, highMax: 300, gap: 2 };

/** The range rules of the SpO2 row in percent (D3-SET-202); the low limit also stays at or above the desaturation limit. */
export const SPO2_RULES: CategoryRules = { lowMin: 50, highMax: 100, gap: 1 };

/** The range rules of the EtCO2 row in mmHg (D3-SET-207). */
export const ETCO2_RULES: CategoryRules = { lowMin: 1, highMax: 99, gap: 2 };

/** The range rules of the awRR row in breaths per minute (D3-SET-209). */
export const AWRR_RULES: CategoryRules = { lowMin: 6, highMax: 100, gap: 2 };

/** Smallest distance between the limits of an NIBP row in mmHg (D3-SET-204 to D3-SET-206). */
const NIBP_GAP_MMHG = 5;

/** The range rules of the systolic NIBP row of the adult and the paediatric category (D3-SET-204). */
export const NIBP_SYS_RULES: Readonly<Record<"adu" | "ped", CategoryRules>> = {
  adu: { lowMin: 25, highMax: 290, gap: NIBP_GAP_MMHG },
  ped: { lowMin: 25, highMax: 240, gap: NIBP_GAP_MMHG },
};

/** The range rules of the mean NIBP row (D3-SET-205). */
export const NIBP_MEAN_RULES: Readonly<Record<"adu" | "ped", CategoryRules>> = {
  adu: { lowMin: 15, highMax: 260, gap: NIBP_GAP_MMHG },
  ped: { lowMin: 15, highMax: 215, gap: NIBP_GAP_MMHG },
};

/** The range rules of the diastolic NIBP row (D3-SET-206). */
export const NIBP_DIA_RULES: Readonly<Record<"adu" | "ped", CategoryRules>> = {
  adu: { lowMin: 10, highMax: 250, gap: NIBP_GAP_MMHG },
  ped: { lowMin: 10, highMax: 200, gap: NIBP_GAP_MMHG },
};

/** Lowest value of the SpO2 desaturation limit in percent (D3-SET-203). */
export const DESAT_MIN_PERCENT = 50;

/** Highest value of the SpO2 desaturation limit in percent: one below the highest SpO2 high limit (D3-SET-203). */
export const DESAT_MAX_PERCENT = 99;

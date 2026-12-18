/**
 * The numbers of the NIBP simulation (04, "NIBP" and "Timings"). Every one is a named constant of
 * the specification; the working defaults name their open question (OQ-2170 to OQ-2178).
 */

/** The pump starts 1.0 s after the start; `Cuff 0` shows from the start (D3-NBP-020, OQ-2170). */
export const PUMP_START_DELAY_MS = 1000;

/** The cuff inflates and re-inflates at 20 mmHg/s (D3-NBP-021, D3-NBP-022, OQ-2170). */
export const INFLATION_RATE_MMHG_PER_S = 20;

/** The cuff empties at 50 mmHg/s after a result, a failure or a stop (D3-NBP-011, D3-NBP-024, OQ-2170). */
export const VENT_RATE_MMHG_PER_S = 50;

/** The step deflation falls by 10 mmHg per step (D3-NBP-023, OQ-2170). */
export const STEP_MMHG = 10;

/** A step is held for two heartbeats (D3-NBP-023, OQ-2170). */
export const STEP_BEATS = 2;

/** A step is held at least 1.0 s and at most 3.0 s, 2.0 s while the heart rate is null or 0 (D3-NBP-023, OQ-2170). */
export const STEP_MIN_MS = 1000;
export const STEP_MAX_MS = 3000;
export const STEP_DEFAULT_MS = 2000;

/** Milliseconds in a minute: the beats of a step come at `hr` per minute. */
export const MS_PER_MINUTE = 60_000;

/** A start without a cuff on the patient ends with `NIBP Loose Cuff` after 10 s (D3-NBP-043, OQ-2176). */
export const NO_CUFF_MS = 10_000;

/** STAT lasts 5 min from its start (D3-NBP-015, OQ-2173). */
export const STAT_PERIOD_MS = 5 * MS_PER_MINUTE;

/** The next STAT measurement starts 4 s after the cuff of the previous one is empty (D3-NBP-015, OQ-2173). */
export const STAT_GAP_MS = 4000;

/** The systolic search: a server systolic at or above the initial pressure minus 10 re-inflates once (D3-NBP-022, OQ-2170). */
export const SEARCH_MARGIN_MMHG = 10;

/** The re-inflation goes to the systolic + 30, rounded up to 10 (D3-NBP-022). */
export const SEARCH_OFFSET_MMHG = 30;
export const SEARCH_ROUNDING_MMHG = 10;

/** The step deflation ends at the first step at or below the diastolic minus 10, 40 mmHg without a diastolic (D3-NBP-024). */
export const END_MARGIN_MMHG = 10;
export const END_WITHOUT_DIASTOLIC_MMHG = 40;

/** The cuff pressure is redrawn at least 4 times per second while it shows (D3-NBP-003). */
export const CUFF_REDRAW_MS = 250;

/** The patient category of the screen, as the trainee settings carry it (D3-PWR-080). */
export type NibpCategory = "adult" | "pediatric";

/** The range of `Initial Pressure` of a category and its factory value (D3-NBP-030, OQ-2174). */
export interface InitialPressureRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly factory: number;
}

/** `Adu`: 80 to 280 mmHg, factory 160 (D3-NBP-030). */
export const ADULT_PRESSURE: InitialPressureRange = { min: 80, max: 280, step: 10, factory: 160 };

/** `Ped`: 80 to 210 mmHg, factory 140 (D3-NBP-030). */
export const PEDIATRIC_PRESSURE: InitialPressureRange = {
  min: 80,
  max: 210,
  step: 10,
  factory: 140,
};

/**
 * The `Initial Pressure` range of a category (D3-NBP-030).
 *
 * @param category - The patient category in force.
 * @returns The range with its step and factory value.
 */
export function pressureRangeOf(category: NibpCategory): InitialPressureRange {
  return category === "adult" ? ADULT_PRESSURE : PEDIATRIC_PRESSURE;
}

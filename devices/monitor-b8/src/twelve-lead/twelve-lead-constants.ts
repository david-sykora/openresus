import type { TwelveLeadSex } from "@openresus/device-sdk/twelve-lead";

/**
 * The duration of the analysis after `12 Lead Now`: every trace of the view stands still except
 * lead `I` and every key is greyed (B8-L12-015, OQ-1304).
 */
export const L12_ANALYSIS_MS = 800;

/**
 * How long the complete lead set must be on before `12 Lead Now` is active: the 10 s of the record
 * (B8-L12-013, OQ-1303).
 */
export const L12_COLLECT_MS = 10_000;

/** The id of the delayed event that ends the analysis (B8-L12-015); a leaving view cancels it (B8-L12-019). */
export const L12_ANALYSIS_TIMER_ID = "l12.analysis";

/** The id of the delayed event that ends the collecting period (B8-L12-013). */
export const L12_READY_TIMER_ID = "l12.ready";

/** The sex that a record takes when none was confirmed, with its default flag (B8-L12-025, OQ-1312). */
export const DEFAULT_SEX: TwelveLeadSex = "male";

/** The age in years that a record takes when none was confirmed, with its default flag (B8-L12-025, OQ-1312). */
export const DEFAULT_AGE_YEARS = 50;

/** The first change of an unset age gives this value (B8-L12-024, OQ-1311). */
export const AGE_FIRST_CHANGE_YEARS = 50;

/** The range of the age spinner (B8-L12-024, `twelveLeadAcquired`). */
export const AGE_MIN_YEARS = 0;
export const AGE_MAX_YEARS = 120;

/** `Saved Reports` lists at most this many records, newest first (B8-L12-023, OQ-1310). */
export const SAVED_REPORTS_MAX_ROWS = 15;

/** The label of the fork of the injected random source that draws the record ids (TL-01). */
export const L12_RNG_LABEL = "twelve-lead";

/**
 * The timings and limits of the 12-lead acquisition (13-statechart, region `acquisition`).
 * The durations and limits are the ones of the specification (L15-L12-002 to L15-L12-007, UI14).
 */

/** How long `12-Lead ECG Unavailable`, `Connect Chest Leads`, `12-Lead Stopped` and `Excessive Noise - 12-Lead Cancelled` show, in milliseconds (L15-L12-002, OQ-191). */
export const TWELVE_LEAD_MESSAGE_MS = 3000;

/** Time from the press of 12-LEAD to the opening of the age prompt, in milliseconds (L15-L12-003, AQ03). */
export const TWELVE_LEAD_PROMPT_OPEN_MS = 1000;

/** The prompts fade in and out over this time, in milliseconds (L15-L12-003, UI14). */
export const TWELVE_LEAD_PROMPT_FADE_MS = 300;

/** `Acquiring 12-Lead` lasts this long, in milliseconds (L15-L12-004, AQ09, AQ14). */
export const TWELVE_LEAD_ACQUIRE_MS = 11_000;

/** `Analyzing 12-Lead` lasts this long, in milliseconds (L15-L12-004, OQ-082, AQ15). */
export const TWELVE_LEAD_ANALYZE_MS = 1200;

/** Noise that lasts this long cancels the 12-lead, in milliseconds (L15-L12-006, AQ13). */
export const TWELVE_LEAD_NOISE_CANCEL_MS = 30_000;

/** Time from the end of the analysis to the opening of the shared 12-lead view with auto print, in milliseconds (L15-L12-007, AQ15). */
export const TWELVE_LEAD_PRINT_START_MS = 1000;

/** The age a prompt that is passed without a value takes, in years (L15-L12-003, OQ-366). */
export const TWELVE_LEAD_DEFAULT_AGE_YEARS = 50;

/** The lowest age of the prompt, in years (L15-L12-003, OQ-080). */
export const TWELVE_LEAD_MIN_AGE_YEARS = 0;

/** The highest age of the prompt, in years (L15-L12-003, OQ-080). */
export const TWELVE_LEAD_MAX_AGE_YEARS = 120;

/** The label of the fork of the device `Rng` that draws the ids of the 12-lead records (AQ15). */
export const TWELVE_LEAD_RNG_LABEL = "twelve-lead";

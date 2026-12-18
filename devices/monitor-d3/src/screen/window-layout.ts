/**
 * The geometry inside the therapy window and the pacer window (D3-SCR-047 to D3-SCR-050), both
 * across x 0..799. The contents are in `therapy-layout.ts`, `aed-layout.ts` and the pacer window.
 */

/** The bottom edge of a window: its last 2 px (D3-SCR-047). */
export const WINDOW_EDGE_PX = 2;

/** The slots of the therapy window (D3-SCR-047): the mode label, the prompt and the right column. */
export const THERAPY_MODE_SLOT_RIGHT = 199;
export const THERAPY_PROMPT_SLOT_LEFT = 200;
export const THERAPY_PROMPT_SLOT_RIGHT = 589;
export const THERAPY_RIGHT_COLUMN_LEFT = 590;

/** The mode label `Manual` or `AED`: centred on x 86, cap top at window top + 10 (D3-SCR-048). */
export const THERAPY_MODE_CENTRE_X = 86;
export const THERAPY_MODE_CAP_OFFSET = 10;

/** The slots of the pacer window (D3-SCR-049). */
export const PACER_MODE_SLOT_RIGHT = 259;
export const PACER_MODE_TEXT_X = 37;
export const PACER_STATUS_SLOT_RIGHT = 532;
export const PACER_STATUS_CENTRE_X = 266;
export const PACER_RATE_SLOT_LEFT = 520;
export const PACER_RATE_SLOT_RIGHT = 659;
export const PACER_OUTPUT_SLOT_LEFT = 660;
export const PACER_OUTPUT_SLOT_RIGHT = 799;

/**
 * The positions of the texts in the pacer window (09 "Panels", about ±5 px, OQ-2468): cap tops from
 * the top of the screen, `x` of the left edge or of the right edge of a text. The digits are
 * right-aligned and narrowed to the fit width of their field when the face in force is wider than
 * the box of the field, so three digits never leave it (UI-34).
 */
export const PACER_MODE_CAP_TOP = 319;
export const PACER_LABEL_CAP_TOP = 321;
export const PACER_RATE_LABEL_X = 530;
export const PACER_OUTPUT_LABEL_X = 662;
export const PACER_LABEL_FIT_PX = 130;
export const PACER_MODE_FIT_PX = 190;
export const PACER_STATUS_CAP_TOP = 393;
export const PACER_STATUS_FIT_PX = 520;
export const PACER_VALUE_CAP_TOP = 352;
export const PACER_RATE_VALUE_RIGHT = 597;
export const PACER_OUTPUT_VALUE_RIGHT = 733;
/** The widest the digits may be: three digits stay inside the box of the field with 2 px to its left edge (D3-PAC-019, OQ-2489). */
export const PACER_RATE_VALUE_FIT_PX = 63;
export const PACER_OUTPUT_VALUE_FIT_PX = 65;
export const PACER_UNIT_CAP_TOP = 400;
export const PACER_RATE_UNIT_X = 627;
export const PACER_RATE_UNIT_FIT_PX = 31;
export const PACER_OUTPUT_UNIT_X = 765;
export const PACER_OUTPUT_UNIT_FIT_PX = 23;

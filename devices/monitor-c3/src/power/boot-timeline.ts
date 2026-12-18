/**
 * The start-up sequence of C3-PWR-010 in milliseconds after the key press `t0`. The machine
 * builds its delays from these times (OQ-540, OQ-541).
 */

/** The operating status LED lights 0.2 s at +0.8 s, is dark 1.0 s and lights steadily from +2.0 s (OQ-566). */
export const OPERATING_LED_ON_MS = 800;
/** The operating status LED goes dark again. */
export const OPERATING_LED_OFF_MS = 1000;
/** The operating status LED lights steadily. */
export const OPERATING_LED_STEADY_MS = 2000;
/** The jog-dial light lights for 0.6 s from +3.0 s (C3-PWR-063). */
export const JOG_LIGHT_ON_MS = 3000;
/** The jog-dial light goes dark again. */
export const JOG_LIGHT_OFF_MS = 3600;

/** The screen is dark from t0 to the jog-dial light (C3-PWR-010 step 1). */
export const DARK_MS = 3000;
/** The jog-dial light shows on the dark screen until the splash screen (step 2). */
export const JOG_LIGHT_SCREEN_MS = 400;
/** The splash screen is shown for 4.2 s (step 3). */
export const SPLASH_MS = 4200;
/** The plain white screen is shown for 4.1 s after a start with the On/Off key (step 4). */
export const BLANK_MS = 4100;

/** The softkey line is drawn alone for 0.5 s before its labels appear (step 5). */
export const SOFTKEY_LINE_MS = 500;
/** The labels of the start mode show until the curve area is drawn (steps 5 and 6). */
export const SOFTKEY_LABELS_MS = 2500;
/** The curve area turns to the palette background before its labels and flat traces (step 6). */
export const CURVE_AREA_MS = 800;
/** The curve labels and flat traces show until the parameter area is drawn (steps 6 and 7). */
export const CURVE_LABELS_MS = 4200;
/** The parameter area is drawn until the status/alarm line follows (steps 7 and 8). */
export const PARAMETER_AREA_MS = 1200;
/** The status/alarm line is drawn until the home screen is complete (step 8). */
export const STATUS_LINE_MS = 200;

/** The start-up with the On/Off key takes this long from t0 to the complete home screen. */
export const FULL_BOOT_MS =
  DARK_MS +
  JOG_LIGHT_SCREEN_MS +
  SPLASH_MS +
  BLANK_MS +
  SOFTKEY_LINE_MS +
  SOFTKEY_LABELS_MS +
  CURVE_AREA_MS +
  CURVE_LABELS_MS +
  PARAMETER_AREA_MS +
  STATUS_LINE_MS;

/** The mode a switch-on starts in, decided by the key (C3-PWR-020). */
export type StartMode = "monitoring" | "aed" | "manual";

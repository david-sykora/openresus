/** The durations of the power and user interface timers in milliseconds (13-statechart, "Timers"). */

/** Holding On/Off for 8 s switches the device off without a prompt (C3-PWR-030). */
export const ON_HOLD_MS = 8000;
/** The `Power off?` prompt closes by itself after 10 s (C3-PWR-025). */
export const POWER_OFF_PROMPT_MS = 10_000;
/** The shutdown image is shown for 6 s (C3-PWR-026, OQ-547). */
export const SHUTDOWN_MS = 6000;
/** The power block changes to the plug and percent 4.5 s after mains comes on (C3-PWR-057, OQ-572). */
export const MAINS_ON_DISPLAY_MS = 4500;
/** The power block changes back to minutes 4.3 s after mains goes off (C3-PWR-057, OQ-572). */
export const MAINS_OFF_DISPLAY_MS = 4300;
/** The remaining running time is recalculated every 10 s (C3-PWR-043). */
export const RUN_TIME_MS = 10_000;
/** The power-down count steps once per second (C3-PWR-048). */
export const POWER_DOWN_STEP_MS = 1000;
/** The power-down count starts at 10 (C3-PWR-048). */
export const POWER_DOWN_START = 10;
/** `Code invalid - Retry?` closes after 10 s (C3-PWR-087, OQ-560). */
export const CODE_RETRY_MS = 10_000;
/** The start-up tone sounds 1.4 s after the home screen is complete (C3-PWR-017, OQ-544). */
export const STARTUP_TONE_DELAY_MS = 1400;

/** The field highlight disappears 10 s after the last jog input (C3-SCR-048, OQ-507). */
export const HIGHLIGHT_MS = 10_000;
/** Context menus, the main menu and submenus close 30 s after the last input (C3-SCR-072, OQ-519). */
export const MENU_MS = 30_000;
/** A softkey context menu closes 3 s after the last softkey press or jog detent (C3-SCR-059, OQ-519). */
export const SOFTKEY_MENU_MS = 3000;
/** The time block switches between the time of day and the mission time every 5 s (UI34, C3-SCR-009). */
export const STATUS_PHASE_MS = 5000;
/** A key with a held action acts after 3 s (C3-CTL-054, OQ-764). */
export const KEY_HOLD_MS = 3000;

/** The number of digits of the access code (C3-PWR-082). */
export const CODE_LENGTH = 4;

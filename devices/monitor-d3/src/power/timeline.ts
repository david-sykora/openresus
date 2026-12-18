/** `t0` (the knob turn) to the main screen: the splash shows this long (D3-PWR-010, `timer.boot`). */
export const BOOT_MS = 2000;

/** One phase of the lamp test: yellow, then red, each this long (D3-PWR-012, `timer.lamp`). */
export const LAMP_PHASE_MS = 1000;

/** The switch-off countdown falls by one every this long (D3-PWR-020, `timer.countdown`). */
export const COUNTDOWN_STEP_MS = 1000;

/** The count the switch-off countdown starts at, shown as `10 s` (D3-PWR-020). */
export const COUNTDOWN_START = 10;

/** The closing phase `Shutting down...` lasts this long (D3-PWR-023, `timer.closing`). */
export const CLOSING_MS = 2500;

/** The depleted condition switches the device off this long after it began (D3-PWR-047, `timer.depleted`). */
export const DEPLETED_OFF_MS = 180_000;

/** The Not Implemented notice disappears this long after its last trigger (D3-MSG-013, `timer.notice`). */
export const NOTICE_MS = 3000;

/** A restart less than this long after a loss of power keeps the settings in force (D3-PWR-034). */
export const RETENTION_LIMIT_MS = 60_000;

/** The red cross of `ledService` is red this long and then unlit this long (D3-PWR-062). */
export const SERVICE_FLASH_HALF_MS = 500;

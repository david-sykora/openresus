/** `t0` to this: the screen stays black after the switch-on press (B8-PWR-010, OQ-1104). */
export const BLACK_PHASE_MS = 1000;

/** The welcome screen with its progress bar lasts this long (B8-PWR-010, OQ-1104). */
export const WELCOME_PHASE_MS = 80_000;

/** The `Powering Down` window waits this long for the second press (B8-PWR-020, B8-PWR-023). */
export const POWERING_DOWN_MS = 10_000;

/** The power-fail alarm of the display ends at the latest this long after the loss (B8-PWR-043, OQ-1109). */
export const POWER_FAIL_MS = 120_000;

/**
 * The alarm light flashes with the period of the medium priority, 1.6 s with 0.8 s lit from the
 * loss (B8-CTL-054, B8-ALM-101); this is one half of the period.
 */
export const POWER_FAIL_FLASH_HALF_MS = 800;

/** The Not Implemented notice ends this long after its last trigger (B8-OPT-003). */
export const NOTICE_MS = 3000;

/**
 * How far the progress bar of the welcome screen has filled: in proportion to the elapsed part of
 * the welcome phase, empty at +1.0 s and full at +81.0 s (B8-PWR-012).
 *
 * @param startedAtMs - The clock time of the switch-on press.
 * @param nowMs - The clock time.
 * @returns A share from 0 to 1.
 */
export function welcomeProgress(startedAtMs: number, nowMs: number): number {
  const elapsed = nowMs - startedAtMs - BLACK_PHASE_MS;
  return Math.min(Math.max(elapsed / WELCOME_PHASE_MS, 0), 1);
}

import { click } from "../machine/harness.test-support.js";
import { PACER_PATIENT, detents } from "../machine/pacer-rig.test-support.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";
import type { ScreenOptions } from "./screen.test-support.js";

/**
 * A switched-on device in pacer mode with the placement picture still open (the first entry after a
 * switch-on, C3-PAC-003). Call `installCanvasStub` and `restoreCanvas` in the test file.
 *
 * @param patient - The patient given before the switch-on.
 * @param options - More options of the screen.
 * @returns The screen, read again after the key.
 */
export function placementScreen(
  patient: PatientOverrides | null = PACER_PATIENT,
  options: ScreenOptions = {},
): MonitoredScreen {
  const screen = monitoredScreen(patient, options);
  click(screen.harness, "pacer");
  screen.refresh();
  return screen;
}

/** A device in pacer mode with the picture closed: the basic panel, the pacer inactive. */
export function basicScreen(
  patient: PatientOverrides | null = PACER_PATIENT,
  options: ScreenOptions = {},
): MonitoredScreen {
  const screen = placementScreen(patient, options);
  click(screen.harness, "soft4");
  screen.refresh();
  return screen;
}

/** A running pacer at 10 mA, 70 /min, DEMAND, with no field selected. */
export function runningScreen(
  patient: PatientOverrides | null = PACER_PATIENT,
  options: ScreenOptions = {},
): MonitoredScreen {
  const screen = basicScreen(patient, options);
  click(screen.harness, "soft3");
  detents(screen.harness, 1);
  click(screen.harness, "soft7");
  screen.refresh();
  return screen;
}

/**
 * Moves the clock of the device and reads the screen again.
 *
 * @param screen - The screen.
 * @param ms - The time to advance.
 */
export function advanceScreen(screen: MonitoredScreen, ms: number): void {
  screen.harness.clock.advanceBy(ms);
  screen.refresh();
}

/**
 * Moves the clock of the device to the moment the next pulse is delivered, one millisecond at a
 * time, and reads the screen again. A pacer that delivers no pulse within 10 s is a failure of the
 * test.
 *
 * @param screen - The screen.
 * @throws {Error} When no pulse comes within 10 s.
 */
export function advanceToPulse(screen: MonitoredScreen): void {
  const before = screen.harness.actor.getSnapshot().context.pacer.pulses.length;
  for (let step = 0; step < 10_000; step += 1) {
    screen.harness.clock.advanceBy(1);
    if (screen.harness.actor.getSnapshot().context.pacer.pulses.length > before) {
      screen.refresh();
      return;
    }
  }
  throw new Error("The pacer delivered no pulse within 10 s");
}

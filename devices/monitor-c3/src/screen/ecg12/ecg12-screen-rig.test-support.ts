import { ECG12_ANALYSIS_MS, ECG12_READY_MS } from "../../ecg12/index.js";
import { ECG12_PATIENT } from "../../machine/ecg12-rig.test-support.js";
import { click, dialPress } from "../../machine/harness.test-support.js";
import { monitoredScreen } from "../monitoring-screen-rig.test-support.js";

import type { PatientOverrides } from "../../monitoring/fixtures.test-support.js";
import type { MonitoredScreen } from "../monitoring-screen-rig.test-support.js";
import type { ScreenOptions } from "../screen.test-support.js";

/** The start-up tone is played 1.4 s after the home screen is complete: the tests of the 12-lead ECG start after it. */
const STARTUP_TONE_SETTLED_MS = 2000;

/**
 * A switched-on device in monitoring mode with the 6-pole cable on the patient, rendered. Call
 * `installCanvasStub` and `restoreCanvas` in the test file.
 *
 * @param patient - The patient given before the switch-on; `null` for none.
 * @param options - More options of the screen.
 * @returns The screen, read again after the start-up.
 */
export function ecg12Screen(
  patient: PatientOverrides | null = ECG12_PATIENT,
  options: ScreenOptions = {},
): MonitoredScreen {
  const screen = monitoredScreen(patient, options);
  advanceScreen(screen, STARTUP_TONE_SETTLED_MS);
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

/** Presses `D-ECG`: the preview opens (or the refusal shows). */
export function openEcg12(screen: MonitoredScreen): void {
  click(screen.harness, "soft5");
  screen.refresh();
}

/** Opens the preview and waits until it is ready (10 s). */
export function readyEcg12(screen: MonitoredScreen): void {
  openEcg12(screen);
  advanceScreen(screen, ECG12_READY_MS);
}

/** Presses `Start` in the ready preview: the patient dialog opens. */
export function dialogEcg12(screen: MonitoredScreen): void {
  readyEcg12(screen);
  click(screen.harness, "soft6");
  screen.refresh();
}

/** Presses `OK` in the dialog: the analysis runs. */
export function analysingEcg12(screen: MonitoredScreen): void {
  dialogEcg12(screen);
  click(screen.harness, "soft6");
  screen.refresh();
}

/** Lets the analysis end: the measured state. */
export function measuredEcg12(screen: MonitoredScreen): void {
  analysingEcg12(screen);
  advanceScreen(screen, ECG12_ANALYSIS_MS);
}

/** Presses the jog dial and turns it: the highlighted row of the dialog is in editing. */
export function editDialogRow(screen: MonitoredScreen): void {
  dialPress(screen.harness);
  screen.refresh();
}

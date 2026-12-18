import { powerOn, sendPatient } from "../machine/harness.test-support.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { installCanvasStub } from "./canvas.test-support.js";
import { renderScreen } from "./screen.test-support.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { RecordedCanvas } from "./canvas.test-support.js";
import type { ScreenFixture, ScreenOptions } from "./screen.test-support.js";

/** A screen over a device that is switched on with a monitored patient (or none). */
export interface MonitoredScreen extends ScreenFixture {
  /** The canvases of the curve fields, in order. */
  readonly canvases: readonly RecordedCanvas[];
}

/**
 * The canvases that are on the screen now, in the order of the curve fields. A canvas that was made
 * again after a change of its curve is in `canvases` too, but not on the screen.
 *
 * @param screen - The screen.
 * @returns What the live canvases drew.
 */
export function liveCanvases(screen: MonitoredScreen): readonly RecordedCanvas[] {
  return [...screen.view.container.querySelectorAll("canvas")].flatMap((canvas) =>
    screen.canvases.filter((entry) => entry.canvas === canvas),
  );
}

/**
 * Renders the screen of a device with the hooks of the monitoring channels, gives it a patient
 * and switches it on. Call `installCanvasStub` and `restoreCanvas` in `beforeEach` and `afterEach`.
 *
 * @param patient - The patient overrides; `null` for no patient.
 * @param options - More options of the screen.
 * @param key - The key that switches the device on.
 * @returns The screen.
 */
export function monitoredScreen(
  patient: PatientOverrides | null = {},
  options: ScreenOptions = {},
  key: "on" | "aed" | "manual" = "on",
): MonitoredScreen {
  const canvases = installCanvasStub();
  const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS, ...options });
  if (patient !== null) {
    sendPatient(screen.harness, monitoredPatient(patient));
  }
  powerOn(screen.harness, key);
  return { ...screen, canvases };
}

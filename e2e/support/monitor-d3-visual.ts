import { expect } from "../fixtures/test.js";
import {
  advanceInSteps,
  attachD3Cuff,
  attachD3Ecg,
  attachD3Sensors,
  openD3WithCustomProfile,
  openD3WithInstructor,
} from "./monitor-d3-steps.js";

import type { MonitorD3Page } from "../pages/monitor-d3.page.js";
import type { InstructorConnection } from "./instructor-connection.js";
import type { D3ProfilePatch } from "./monitor-d3-steps.js";
import type { ServerControl } from "./server-control.js";
import type { Page } from "@playwright/test";

/**
 * The capture time after the turn of the knob for a device that has finished its first relearn:
 * 19.75 s. The relearn starts when the main screen appears (2.0 s), the HR shows from 10.0 s and
 * `Learning ECG` ends at 17.0 s. The time is 250 ms from the whole seconds of the runtime and of the
 * date and time (the turn is at 12:00:00.5), 200 ms after the heart of the beat
 * at 19.4 s and 450 ms before the next one at 20.2 s: the beats of the sinus rhythm of 75 per
 * minute come every 800 ms and the heart is drawn for 200 ms each (checked by scanning the page
 * every 25 ms). Keep a capture at least 120 ms from every one of those edges.
 */
export const RELEARNED_CAPTURE_MS = 19_750;

/** The time a baseline is taken after a change that started a relearn: 2.5 s later, 350 ms from the beat at 22.6 s and 300 ms from the heart of the beat at 21.8 s. */
export const AFTER_TRIGGER_MS = 2500;

/**
 * The capture time after the turn of the knob for a device whose CO2 module has started (20 s) and
 * zeroed (10 s) and whose sampling line has given the first breath: 39.75 s. The module starts with
 * the switch-on turn (OQ-2432), so the start-up ends at 20.0 s, the zeroing at 30.0 s and the first
 * breath follows within a breath period. The time is a whole number of 4 s after {@link RELEARNED_CAPTURE_MS}, so it has
 * the same distance (250 ms, 200 ms after the heart, 450 ms before the next) from the edges of the
 * whole seconds and of the beats of the sinus rhythm (a beat every 800 ms, a whole second every
 * 1000 ms, both after 4 s); the values of the sensors do not change between breaths.
 */
export const ALL_SENSORS_CAPTURE_MS = 39_750;

/** The runtime at {@link ALL_SENSORS_CAPTURE_MS}. */
export const RUNTIME_AT_ALL_SENSORS = "00:39";

/** The sweeps are drawn in steps of 0.4 s, as on a running device. */
export const STEP_MS = 400;

/** The runtime at {@link RELEARNED_CAPTURE_MS}. */
export const RUNTIME_AT_RELEARNED = "00:19";

/** What an ECG baseline works with. */
export interface MonitoredD3 {
  readonly device: MonitorD3Page;
  readonly instructor: InstructorConnection;
  readonly serverControl: ServerControl;
}

/** What a monitored scene changes besides the cable. */
export interface MonitoredOptions {
  /** The therapy pads are on the patient. */
  readonly pads?: boolean;
  /** The SpO2 probe and the CO2 sampling line are on the patient. */
  readonly sensors?: boolean;
  /** The NIBP cuff is on the patient (D3-NBP-043). */
  readonly cuff?: boolean;
}

/**
 * Starts a session whose model is MonitorD3 with a built-in profile, gives the patient a sinus
 * rhythm and the 3-wire cable (and the pads on request), switches the device on into a mode by a
 * click on its label and runs `ms` after the turn in steps (TE-03). Every input of the picture is a
 * step of the test (TE-05).
 *
 * @param page - The page of the device.
 * @param serverControl - The clock control of the end-to-end server.
 * @param profile - The built-in setup profile, or the changes of a custom profile made from `als-training` (the therapy baselines).
 * @param label - The label of the mode position.
 * @param ms - The time to run after the turn.
 * @param options - Pads, sensors and the cuff.
 * @param beforeTurn - A step of the scene that comes before the turn of the knob (an instructor command).
 * @returns The device, the instructor and the clock control.
 */
export async function openMonitored(
  page: Page,
  serverControl: ServerControl,
  profile: string | D3ProfilePatch,
  label: string,
  ms: number,
  options: MonitoredOptions = {},
  beforeTurn?: (instructor: InstructorConnection) => Promise<void>,
): Promise<MonitoredD3> {
  const { device, instructor } =
    typeof profile === "string"
      ? await openD3WithInstructor(page, serverControl, profile)
      : await openD3WithCustomProfile(page, serverControl, profile);
  await attachD3Ecg(instructor);
  if (options.pads === true) {
    await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
  }
  if (options.sensors === true) {
    await attachD3Sensors(instructor);
  }
  if (options.cuff === true) {
    await attachD3Cuff(instructor);
  }
  await beforeTurn?.(instructor);
  await device.turnTo(label);
  await advanceInSteps(device, serverControl, ms, STEP_MS);
  await expect(device.powerState()).toHaveAttribute("data-screen", "main");
  return { device, instructor, serverControl };
}

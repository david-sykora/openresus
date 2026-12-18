import type { DeviceInstanceId } from "@openresus/protocol";

import { expect } from "../fixtures/test.js";

import type { MonitorL15Page } from "../pages/monitor-l15.page.js";
import type { InstructorConnection } from "./instructor-connection.js";

/** Systolic and diastolic pressure of the patient of the NIBP journeys, and the MAP the device works out from them. */
export const NIBP_SYSTOLIC_MMHG = 128;
export const NIBP_DIASTOLIC_MMHG = 82;
export const NIBP_MAP_MMHG = 97;

/** Time after the vitals are set until the module is ready and the area shows the pressure (L15-NBP-001). */
const NIBP_SETTLE_MS = 4_000;

/** A measurement takes 35 to 45 s (L15-NBP-003): none ends before this, so the step jumps over the start. */
const MEASUREMENT_NOT_BEFORE_MS = 34_000;

/** One step of the page clock while a measurement is waited for; the failure message shows for 3 s. */
const POLL_STEP_MS = 500;

/** Real time the server gets to log the device's report; the page clock does not run during it. */
const LOGGED_TIMEOUT_MS = 30_000;

/** The log entries that report the end of a NIBP measurement. */
export type NibpEndType = "nibpMeasured" | "nibpFailed";

/**
 * The instance ID of the device that joined the session.
 *
 * @throws {Error} When no device has joined yet; the caller waits for it first.
 */
export function joinedDeviceId(instructor: InstructorConnection): DeviceInstanceId {
  const id = instructor.deviceInstanceId();
  if (id === undefined) {
    throw new Error("No device has joined the training yet.");
  }
  return id;
}

/**
 * Boots the device with the cuff on the patient and a fixed blood pressure. No ECG cable and no
 * probe are attached, so nothing on the screen depends on the rhythm. The run is started by the
 * caller; the device page must pin its client id so the seeded duration of a measurement is the same
 * in every run.
 */
export async function startNibpScene(
  device: MonitorL15Page,
  instructor: InstructorConnection,
): Promise<void> {
  await device.boot();
  await instructor.command({ type: "setAttachment", attachment: "nibpCuff", value: true });
  await instructor.command({
    type: "setVitals",
    vitals: { systolic: NIBP_SYSTOLIC_MMHG, diastolic: NIBP_DIASTOLIC_MMHG },
    transitionMs: 0,
  });
  await device.advance(NIBP_SETTLE_MS);
}

/**
 * Moves the page clock of the device until the session has logged `count` entries of `type`: first
 * to just before the earliest end of a measurement, then in half seconds. Call it right after the
 * NIBP key, once per measurement.
 */
export async function runMeasurementUntilLogged(
  device: MonitorL15Page,
  instructor: InstructorConnection,
  type: NibpEndType,
  count: number,
): Promise<void> {
  await device.advance(MEASUREMENT_NOT_BEFORE_MS);
  await expect
    .poll(
      async () => {
        await device.advance(POLL_STEP_MS);
        return instructor.eventsOfType(type).length;
      },
      { timeout: LOGGED_TIMEOUT_MS },
    )
    .toBe(count);
}

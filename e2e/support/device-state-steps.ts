import { expect } from "../fixtures/test.js";
import { PATIENT_TICK_MS } from "./instructor-connection.js";
import { joinedDeviceId, runMeasurementUntilLogged } from "./nibp-steps.js";
import { startPacer, startPacingScene, stopPacer } from "./pacing-steps.js";

import type { TestSession } from "../fixtures/test.js";
import type { MonitorL15Page } from "../pages/monitor-l15.page.js";
import type { ServerControl } from "./server-control.js";

/** The current of the tablet, and the capture threshold the instructor sets so that this current captures. */
export const CAPTURING_CURRENT_MA = 20;

/** How long the pacer runs before it is stopped; more than the 10 s after which it counts as set (L15-PAC-025). */
const PACING_RUN_MS = 12_000;

/** Time between the key presses of the tablet in page milliseconds. */
const PRESS_GAP_MS = 300;

/** Ticks the server until the patient is captured by the pacing, which only a patient tick decides. */
async function waitForCapture(session: TestSession, serverControl: ServerControl): Promise<void> {
  await expect
    .poll(async () => {
      await serverControl.advanceClock(PATIENT_TICK_MS);
      return session.instructor.eventsOfType("pacingCaptureChanged").length;
    })
    .toBeGreaterThan(0);
}

/**
 * What the trainee does at the tablet, in the order of the rows of the run record: PACER on,
 * the rate and the current raised to 20 mA (a "changed", a "started" and a "changed" row), the capture
 * the patient shows, 12 s of pacing (a "set" row), PACER off, SYNC on and a NIBP measurement that fails
 * with Motion. The run is started by the caller. Every step moves the
 * session time by explicit steps.
 */
export async function runDeviceStateScene(
  session: TestSession,
  serverControl: ServerControl,
  device: MonitorL15Page,
): Promise<void> {
  const { instructor } = session;
  await startPacingScene(device, instructor);
  await instructor.command({ type: "setPacingResponse", captureThresholdMa: CAPTURING_CURRENT_MA });
  await instructor.command({ type: "setAttachment", attachment: "nibpCuff", value: true });
  await expect.poll(() => instructor.deviceInstanceId()).toBeDefined();

  await startPacer(device, instructor, serverControl, CAPTURING_CURRENT_MA);
  await waitForCapture(session, serverControl);
  // Only the session moves on: a long step of the page clock of the tablet, with no packet from the
  // server in it, would make its socket report a lost connection. This does not weaken the journey:
  // the "set" row is derived in the control panel from the logged session times (`pacingRows`),
  // which the server clock drives; the 10 s timer of the tablet itself is not what the journey checks.
  await serverControl.advanceClock(PACING_RUN_MS);
  await stopPacer(device, instructor, serverControl);

  await device.advance(PRESS_GAP_MS);
  await device.press("SYNC");
  await expect.poll(() => instructor.eventsOfType("syncChanged")).toHaveLength(1);

  await instructor.command({
    type: "setNextNibpFailure",
    deviceInstanceId: joinedDeviceId(instructor),
    kind: "motion",
  });
  await device.press("NIBP");
  await runMeasurementUntilLogged(device, instructor, "nibpFailed", 1);
}

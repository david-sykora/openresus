import { expect } from "../fixtures/test.js";

import type { MonitorL15Page } from "../pages/monitor-l15.page.js";

/** The page clock steps while a test waits for the heart symbol to light at a detected QRS, in ms. */
const QRS_POLL_STEP_MS = 20;

/** The most steps a test takes while it waits for a QRS (sinus 80 gives a QRS every 750 ms). */
const QRS_POLL_MAX_STEPS = 100;

/**
 * Time after the heart symbol lit at which the baselines are taken: it was dark again 150 ms after
 * the QRS and the next QRS comes 750 ms (80 per minute) or 800 ms (75 per minute) after the first, so
 * the frame is 300 ms or more from both edges of the symbol (at least 120 ms), and at least 450 ms from the last
 * change of a prompt or message, so no fade (0.3 s) is on the screen.
 */
const FREEZE_AFTER_QRS_MS = 450;

/**
 * Steps the page clock until the heart symbol lights, which is the instant after a QRS was
 * detected (L15-SCR-010). The steps are fixed, so the instant is the same in every run.
 */
async function advanceToDetectedQrs(device: MonitorL15Page): Promise<void> {
  for (let step = 0; step < QRS_POLL_MAX_STEPS; step += 1) {
    await device.advance(QRS_POLL_STEP_MS);
    if ((await device.heart().count()) > 0) {
      return;
    }
  }
  throw new Error("The heart symbol did not light: no QRS was detected.");
}

/** Moves the page clock to a frame that is 450 ms after a detected QRS: no symbol, no fade, no pulse (testing.md "Order independence"). */
export async function advanceToQuietFrame(device: MonitorL15Page): Promise<void> {
  await advanceToDetectedQrs(device);
  await device.advance(FREEZE_AFTER_QRS_MS);
  await expect(device.heart()).toHaveCount(0);
}

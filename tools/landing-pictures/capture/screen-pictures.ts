import { expect } from "../../../e2e/fixtures/test.js";
import { MonitorG1Page } from "../../../e2e/pages/monitor-g1.page.js";
import { hideMenuButton, useEnglish } from "./device-look.js";
import { verifyDevicePatient } from "./verify-run.js";

import type { LandingScene } from "./landing-scene.js";
import type { PictureCodec } from "./picture-codec.js";
import type { BrowserContext } from "@playwright/test";

/** The viewport of the MonitorG1 page: the landscape stage of 1280 x 720 px fills it at the scale 1.5. */
const SCREEN_VIEWPORT = { width: 1920, height: 1080 } as const;

/** The step in which the sweeps are drawn while the device runs, in ms (as the baselines of the device). */
const SCREEN_STEP_MS = 400;

/**
 * How long the sweeps run before the picture, in ms: 2.8 s after the first frame, as the monitoring
 * baselines of MonitorG1, so the three traces show the wave, the erase bar and the part that the
 * previous sweep has not yet cleared. Nothing on the idle screen blinks or pulses (no charge, no pacing,
 * SYNC off), so no edge in time lies near the picture; the page clock is paused and moves only by these
 * steps (TE-03).
 */
const SCREEN_RUN_MS = 2_800;

/** The number the first phase of `post-rosc-adult` gives the ECG row, which proves the first snapshot arrived. */
const SCREEN_READY_HEART_RATE = "98";

/**
 * MonitorG1 on its landscape stage with the pads, the probe, the sampling line and the NIBP cuff attached, the sweeps
 * of the sinus rhythm of the first phase of `post-rosc-adult` drawn for 2.8 s, and nothing charged or
 * pacing. MonitorG1 has no front art, so the picture is its screen, taken whole and not framed.
 * MonitorG1 cannot run the scenario (it has no 12-lead), so it joins before the scenario is chosen and
 * its page rejoins as the known instance (MP-06). The server clock and the page clock
 * move together (TE-03).
 */
export async function captureMonitorG1(
  context: BrowserContext,
  scene: LandingScene,
  codec: PictureCodec,
): Promise<void> {
  // The cuff is not part of the patient's vitals: it only enables `Measure BP` (G1-NBP-014), as in the baselines of the device.
  await scene.instructor.command({ type: "setAttachment", attachment: "nibpCuff", value: true });
  const page = await context.newPage();
  await useEnglish(page);
  const device = new MonitorG1Page(page);
  await device.open(scene.session.sessionCode, SCREEN_VIEWPORT);
  await expect(device.region("ecg.number")).toHaveText(SCREEN_READY_HEART_RATE);
  for (let done = 0; done < SCREEN_RUN_MS; done += SCREEN_STEP_MS) {
    const step = Math.min(SCREEN_STEP_MS, SCREEN_RUN_MS - done);
    await scene.serverControl.advanceClock(step);
    await device.advance(step);
  }
  await device.dismissSoundHint();
  // The patient is still the one of the first phase: nothing is written otherwise.
  verifyDevicePatient(scene.instructor);
  await hideMenuButton(page);
  await codec.saveScreen("g1", await page.screenshot());
  await page.close();
}

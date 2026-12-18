import { expect, test } from "../fixtures/test.js";
import { advanceInSteps, openD3WithInstructor } from "../support/monitor-d3-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-d3";

/**
 * The capture time after the turn of the knob: past the start-up (2.0 s) and the lamp test (2 x 1.0
 * s), and 0.25 s after a whole second of the runtime. The turn is at 12:00:00.5, so
 * the edges of the date and time lie half a second after those of the runtime and the capture is 0.25 s
 * from both (at least 120 ms). The sweeps are drawn in steps of 0.4 s, as on
 * a running device.
 */
const CAPTURE_MS = 6250;
const STEP_MS = 400;

/** The texts at the capture: the runtime counts from the turn and the date and time are the ones of the page clock in UTC, the time zone of the container (D3-SCR-023, D3-SCR-051, OQ-2403). */
const RUNTIME_AT_CAPTURE = "00:06";
const DATE_TIME_AT_CAPTURE = "2026-01-01 12:00:06";

test.beforeEach(() => {
  requireVisualContainer();
});

test("D3-SCR-006 D3-SCR-013 D3-SCR-014 D3-SCR-030 to D3-SCR-045 D3-SCR-053 D3-SCR-057 monitor-d3-main-monitor baseline: the factory profile in Monitor mode, three rows II dashed, Pleth flat and CO2 flat at zero, the four blocks with their limits and no-value bars, the alarm-off cross in the PR block, Freeze and Trends", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "factory");
  await device.turnTo("Monitor");
  await advanceInSteps(device, serverControl, CAPTURE_MS, STEP_MS);
  await expect(device.runtime()).toHaveText(RUNTIME_AT_CAPTURE);
  await expect(device.dateTime()).toHaveText(DATE_TIME_AT_CAPTURE);
  await device.unlockAudio();
  await expectScreenshot(page, "main-monitor", PREFIX);
});

test("D3-SCR-017 D3-SCR-047 D3-SCR-048 monitor-d3-main-manual baseline: the factory profile in Manual Defib mode without an auxiliary row, the ECG row and block y 47..257 and the therapy window with Manual y 259..424, no bottom separator", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "factory");
  await device.turnTo("Manual Defib");
  await advanceInSteps(device, serverControl, CAPTURE_MS, STEP_MS);
  await expect(device.runtime()).toHaveText(RUNTIME_AT_CAPTURE);
  await expect(device.dateTime()).toHaveText(DATE_TIME_AT_CAPTURE);
  await device.unlockAudio();
  await expectScreenshot(page, "main-manual", PREFIX);
});

test("D3-SCR-015 D3-SCR-016 D3-SCR-034 monitor-d3-main-manual-aux baseline: the als-training profile in Manual Defib mode, the therapy window y 163..328 and the CO2 auxiliary row with its scale lines and block", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "als-training");
  await device.turnTo("Manual Defib");
  await advanceInSteps(device, serverControl, CAPTURE_MS, STEP_MS);
  await expect(device.runtime()).toHaveText(RUNTIME_AT_CAPTURE);
  await expect(device.dateTime()).toHaveText(DATE_TIME_AT_CAPTURE);
  await device.unlockAudio();
  await expectScreenshot(page, "main-manual-aux", PREFIX);
});

test("D3-SCR-015 D3-SCR-016 D3-SCR-048 monitor-d3-main-aed-aux baseline: the als-training profile in AED mode, the therapy window labelled AED and the CO2 auxiliary row", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "als-training");
  await device.turnTo("AED");
  await advanceInSteps(device, serverControl, CAPTURE_MS, STEP_MS);
  await expect(device.runtime()).toHaveText(RUNTIME_AT_CAPTURE);
  await expect(device.dateTime()).toHaveText(DATE_TIME_AT_CAPTURE);
  await device.unlockAudio();
  await expectScreenshot(page, "main-aed-aux", PREFIX);
});

test("D3-SCR-018 D3-SCR-049 monitor-d3-main-pacer baseline: the factory profile in Pacer mode, the rows II and Pleth, the ECG block y 47..190, the SpO2 and PR blocks and the empty pacer window y 307..424", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "factory");
  await device.turnTo("Pacer");
  await advanceInSteps(device, serverControl, CAPTURE_MS, STEP_MS);
  await expect(device.runtime()).toHaveText(RUNTIME_AT_CAPTURE);
  await expect(device.dateTime()).toHaveText(DATE_TIME_AT_CAPTURE);
  await device.unlockAudio();
  await expectScreenshot(page, "main-pacer", PREFIX);
});

import { expect, test } from "../fixtures/test.js";
import {
  advanceTogether,
  openD3WithInstructor,
  setD3Battery,
} from "../support/monitor-d3-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-d3";

/** The start-up: the splash lasts 2.0 s, then the lamp test shows yellow for 1.0 s and red for 1.0 s (D3-PWR-010, D3-PWR-012). */
const BOOT_MS = 2000;
const LAMP_PHASE_MS = 1000;

/**
 * The captures, each at least 120 ms away from every timer edge (the boot, the lamp phases, the countdown steps, the
 * closing phase, the flashing) and, where the main screen shows, from the whole seconds of the runtime (since the
 * turn) and of the date and time (the turn is at 12:00:00.5, so its edges lie half a second after
 * those of the runtime): a capture at k s + 0.25 s is 250 ms from both.
 */
const SPLASH_CAPTURE_MS = 1000;
const LAMP_YELLOW_CAPTURE_MS = 2250;
const LAMP_RED_CAPTURE_MS = 3250;
const RUNNING_CAPTURE_MS = 5250;
const COUNTDOWN_CAPTURE_MS = 3500;
const COUNTDOWN_MS = 10_000;
const CLOSING_CAPTURE_MS = 1000;
const SERVICE_LIT_CAPTURE_MS = 250;

test.beforeEach(() => {
  requireVisualContainer();
});

test("D3-PWR-010 D3-PWR-011 D3-CTL-067 monitor-d3-splash baseline: 1.0 s after the turn to Monitor, the splash white with the wordmark MonitorD3 and the slate-blue band, the knob at 315 degrees, the lamp unlit", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "als-training");
  await device.turnTo("Monitor");
  await advanceTogether(device, serverControl, SPLASH_CAPTURE_MS);
  await expect(device.powerState()).toHaveAttribute("data-screen", "splash");
  await expect(device.knobCap()).toHaveAttribute("data-angle", "315");
  await device.unlockAudio();
  await expectScreenshot(page, "splash", PREFIX);
});

test("D3-PWR-012 D3-CTL-070 OQ-2401 monitor-d3-lamp-yellow baseline: 2.25 s after the turn, the main screen and the alarm lamp tinted yellow", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "als-training");
  await device.turnTo("Monitor");
  await advanceTogether(device, serverControl, LAMP_YELLOW_CAPTURE_MS);
  await expect(device.powerState()).toHaveAttribute("data-screen", "main");
  await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "yellow");
  await expect(device.runtime()).toHaveText("00:02");
  await expect(device.dateTime()).toHaveText("2026-01-01 12:00:02");
  await device.unlockAudio();
  await expectScreenshot(page, "lamp-yellow", PREFIX);
});

test("D3-PWR-012 D3-CTL-070 OQ-2401 monitor-d3-lamp-red baseline: 3.25 s after the turn, the alarm lamp tinted red", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "als-training");
  await device.turnTo("Monitor");
  await advanceTogether(device, serverControl, LAMP_RED_CAPTURE_MS);
  await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "red");
  await expect(device.runtime()).toHaveText("00:03");
  await expect(device.dateTime()).toHaveText("2026-01-01 12:00:03");
  await device.unlockAudio();
  await expectScreenshot(page, "lamp-red", PREFIX);
});

test("D3-PWR-012 D3-CTL-075 monitor-d3-running-monitor baseline: 5.25 s after the turn, the lamp steady yellow for the low ECG Lead Off, the key-row symbols backlit white, the knob at 315 degrees", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "als-training");
  await device.turnTo("Monitor");
  await advanceTogether(device, serverControl, RUNNING_CAPTURE_MS);
  await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "yellow");
  await expect(device.keyLight("menu")).toHaveAttribute("data-backlit", "true");
  await expect(device.runtime()).toHaveText("00:05");
  await expect(device.dateTime()).toHaveText("2026-01-01 12:00:05");
  await device.unlockAudio();
  await expectScreenshot(page, "running-monitor", PREFIX);
});

test("D3-CTL-006 D3-CTL-075 D3-CTL-067 monitor-d3-running-aed baseline: 5.25 s after the turn to AED, the key-row symbols dark grey, the knob at 90 degrees", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "als-training");
  await device.turnTo("AED");
  await advanceTogether(device, serverControl, RUNNING_CAPTURE_MS);
  await expect(device.knobCap()).toHaveAttribute("data-angle", "90");
  await expect(device.keyLight("menu")).toHaveAttribute("data-backlit", "false");
  await expect(device.runtime()).toHaveText("00:05");
  await expect(device.dateTime()).toHaveText("2026-01-01 12:00:05");
  await device.unlockAudio();
  await expectScreenshot(page, "running-aed", PREFIX);
});

test("D3-PWR-020 D3-SCR-084 monitor-d3-countdown baseline: 3.5 s into the switch-off delay, the black screen with System will shut down and 7 s, the knob at Off", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "als-training");
  await device.turnTo("Monitor");
  await advanceTogether(device, serverControl, BOOT_MS + 2 * LAMP_PHASE_MS);
  await device.turnTo("Off");
  await advanceTogether(device, serverControl, COUNTDOWN_CAPTURE_MS);
  await expect(device.countdownCount()).toHaveText("7 s");
  await device.unlockAudio();
  await expectScreenshot(page, "countdown", PREFIX);
});

test("D3-PWR-023 D3-SCR-084 monitor-d3-closing baseline: 1.0 s into the closing phase, the black screen with only Shutting down...", async ({
  page,
  serverControl,
}) => {
  const { device } = await openD3WithInstructor(page, serverControl, "als-training");
  await device.turnTo("Monitor");
  await advanceTogether(device, serverControl, BOOT_MS + 2 * LAMP_PHASE_MS);
  await device.turnTo("Off");
  await advanceTogether(device, serverControl, COUNTDOWN_MS + CLOSING_CAPTURE_MS);
  await expect(device.closing()).toHaveText("Shutting down...");
  await device.unlockAudio();
  await expectScreenshot(page, "closing", PREFIX);
});

test("D3-PWR-062 D3-PWR-063 D3-CTL-072 OQ-2402 monitor-d3-no-battery-service-lit baseline: switched off on mains without a battery, 0.25 s into a red phase, the red cross lit, the tick and the battery indicator unlit", async ({
  page,
  serverControl,
}) => {
  const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
  await setD3Battery(instructor, "absent");
  await expect(device.lamp("ledService")).toHaveAttribute("data-lit", "true");
  await device.advance(SERVICE_LIT_CAPTURE_MS);
  await expect(device.lamp("ledService")).toHaveAttribute("data-lit", "true");
  await expect(device.lamp("ledOk")).toHaveAttribute("data-lit", "false");
  await device.unlockAudio();
  await expectScreenshot(page, "no-battery-service-lit", PREFIX);
});

import { expect, test } from "../fixtures/test.js";
import {
  advanceTogether,
  openDeviceWithInstructor,
  setMains,
} from "../support/monitor-b8-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-b8";

/** The time after the switch-on press at which the welcome screen is captured: 40 s into the welcome phase (B8-PWR-012). */
const WELCOME_CAPTURE_MS = 41_000;

/**
 * The time after the mains loss at which the power-fail alarm is captured: 300 ms, at least 120 ms
 * from the flash edges at 0 and 800 ms (B8-CTL-054).
 */
const POWER_FAIL_CAPTURE_MS = 300;

/**
 * The time after the switch-on press at which the normal screen is captured: 750 ms. The session
 * clock of a device in these tests is 0.5 s at the press, so it stands at :00.25 of a second, 250 ms
 * from both edges of the colon of the time (B8-SCR-024).
 */
const ON_CAPTURE_MS = 750;

test.beforeEach(() => {
  requireVisualContainer();
});

test("B8-CTL-003 B8-CTL-051 B8-PWR-031 monitor-b8-nopower baseline: no mains, the glass black, every indicator dark, the mains indicator included", async ({
  page,
  serverControl,
}) => {
  const { device, instructor } = await openDeviceWithInstructor(page, serverControl);
  await setMains(instructor, false);
  await expect(device.screen()).toHaveAttribute("data-power-state", "noPower");
  await expect(device.lamp("mains_led")).toHaveAttribute("data-lit", "false");
  await device.unlockAudio();
  await expectScreenshot(page, "nopower", PREFIX);
});

test("B8-CTL-003 B8-CTL-050 B8-CTL-051 B8-PWR-030 B8-PWR-031 monitor-b8-standby-mains baseline: switched off with the button, the glass black, the mains indicator lit, the power indicator dark", async ({
  page,
  serverControl,
}) => {
  const { device } = await openDeviceWithInstructor(page, serverControl, "als-training");
  await device.pressPower();
  await device.pressPower();
  await device.pressPower();
  await expect(device.screen()).toHaveAttribute("data-power-state", "standby");
  await expect(device.lamp("mains_led")).toHaveAttribute("data-lit", "true");
  await expect(device.lamp("power_led")).toHaveAttribute("data-lit", "false");
  await device.unlockAudio();
  await expectScreenshot(page, "standby-mains", PREFIX);
});

test("B8-PWR-010 B8-PWR-011 B8-PWR-012 B8-CTL-050 monitor-b8-welcome baseline: the welcome screen 41 s after the press, the progress bar half full, the power indicator lit", async ({
  page,
  serverControl,
}) => {
  const { device } = await openDeviceWithInstructor(page, serverControl);
  await device.pressPower();
  await advanceTogether(device, serverControl, WELCOME_CAPTURE_MS);
  await expect(device.screen()).toHaveAttribute("data-screen", "welcome");
  await expect(device.welcomeFill()).toHaveCSS("width", "239px");
  await expect(device.lamp("power_led")).toHaveAttribute("data-lit", "true");
  await device.unlockAudio();
  await expectScreenshot(page, "welcome", PREFIX);
});

test("B8-PWR-017 B8-PWR-018 B8-CTL-050 B8-CTL-051 monitor-b8-on baseline: switched on, the normal screen drawn 750 ms after the start, both indicators lit, the alarm light unlit", async ({
  page,
  serverControl,
}) => {
  const { device } = await openDeviceWithInstructor(page, serverControl, "als-training");
  await device.pressPower();
  await expect(device.screen()).toHaveAttribute("data-power-state", "on");
  await advanceTogether(device, serverControl, ON_CAPTURE_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expect(device.lamp("power_led")).toHaveAttribute("data-lit", "true");
  await expect(device.lamp("mains_led")).toHaveAttribute("data-lit", "true");
  await device.unlockAudio();
  await expectScreenshot(page, "on", PREFIX);
});

test("B8-PWR-020 B8-PWR-021 monitor-b8-powering-down baseline: the Powering Down window 480 x 140 px centred over the normal screen, the indicators as when on", async ({
  page,
  serverControl,
}) => {
  const { device } = await openDeviceWithInstructor(page, serverControl, "als-training");
  await device.pressPower();
  await advanceTogether(device, serverControl, ON_CAPTURE_MS);
  await device.pressPower();
  await expect(device.poweringDownWindow()).toBeVisible();
  await device.unlockAudio();
  await expectScreenshot(page, "powering-down", PREFIX);
});

test("B8-PWR-042 B8-PWR-043 B8-CTL-054 B8-CTL-056 monitor-b8-power-fail-lit baseline: mains lost while on, the glass black, every indicator dark except the right alarm light part tinted yellow in its lit phase", async ({
  page,
  serverControl,
}) => {
  const { device, instructor } = await openDeviceWithInstructor(
    page,
    serverControl,
    "als-training",
  );
  await device.pressPower();
  await device.advance(100);
  await setMains(instructor, false);
  await expect(device.screen()).toHaveAttribute("data-power-state", "powerFail");
  await device.advance(POWER_FAIL_CAPTURE_MS);
  await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "true");
  await expect(device.lamp("power_led")).toHaveAttribute("data-lit", "false");
  await expect(device.lamp("mains_led")).toHaveAttribute("data-lit", "false");
  await device.unlockAudio();
  await expectScreenshot(page, "power-fail-lit", PREFIX);
});

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import {
  advanceTogether,
  joinB8,
  openDeviceWithInstructor,
  startSession,
} from "../support/monitor-b8-steps.js";

/** How long a device join and a following session:state may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** Viewport of the control panel in the journeys: the compact layout. */
const PANEL_VIEWPORT = { width: 1180, height: 820 } as const;

/** Time after the switch-on press of the stages of the realistic start-up (B8-PWR-010): the end of the black phase, the middle and the end of the welcome screen. */
const BLACK_PHASE_MS = 1000;
const WELCOME_HALF_MS = 40_000;
const WELCOME_REST_MS = 40_000;

/** The `Powering Down` window waits this long for the second press (B8-PWR-023). */
const POWERING_DOWN_MS = 10_000;

/** The width of the inside of the progress bar at its middle: 478 px of the bar of 480 px, halved (B8-PWR-012). */
const HALF_BAR_PX = 239;

test.describe("MonitorB8 power journeys", () => {
  test("B8-PWR-001 B8-PWR-003 B8-PWR-010 B8-PWR-011 B8-PWR-012 B8-PWR-013 B8-PWR-015 B8-PWR-030 B8-PWR-031 B8-CTL-003 B8-CTL-050 B8-CTL-051 PW01 PW03 PW04 the realistic start: standby, black, the welcome screen with its filling bar, then the normal screen", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDeviceWithInstructor(page, serverControl);
    await expect(device.screen()).toHaveAttribute("data-power-state", "standby");
    await expect(device.lamp("mains_led")).toHaveAttribute("data-lit", "true");
    await expect(device.lamp("power_led")).toHaveAttribute("data-lit", "false");
    await device.unlockAudio();
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "starting");
    await expect(device.screen()).toHaveAttribute("data-screen", "dark");
    await expect(device.lamp("power_led")).toHaveAttribute("data-lit", "true");
    await expect
      .poll(() => instructor.eventsOfType("powerChanged").map((entry) => entry.payload.on))
      .toEqual([true]);

    // A press during the start-up has no effect (B8-PWR-013).
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "starting");

    await advanceTogether(device, serverControl, BLACK_PHASE_MS);
    await expect(device.screen()).toHaveAttribute("data-screen", "welcome");
    await expect(device.welcome()).toContainText("MonitorB8");
    await expect(device.welcome()).toContainText("Critical Care");
    await expect(device.welcomeFill()).toHaveCSS("width", "0px");

    await advanceTogether(device, serverControl, WELCOME_HALF_MS);
    await expect(device.welcomeFill()).toHaveCSS("width", `${String(HALF_BAR_PX)}px`);
    await expect(device.screen()).toHaveAttribute("data-power-state", "starting");

    await advanceTogether(device, serverControl, WELCOME_REST_MS);
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");
    await expect(device.screen()).toHaveAttribute("data-screen", "main");
    await expect(device.welcome()).toHaveCount(0);
    await expect(device.lamp("power_led")).toHaveAttribute("data-lit", "true");
    await expect(device.lamp("mains_led")).toHaveAttribute("data-lit", "true");
  });

  test("B8-PWR-016 B8-PWR-020 B8-PWR-021 B8-PWR-022 B8-PWR-023 B8-PWR-025 B8-PWR-030 PW02 PW06 PW07 PW08 the instant start is on at once; the first press opens the Powering Down window, the second switches off, and without it the window goes after 10 s", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDeviceWithInstructor(
      page,
      serverControl,
      "als-training",
    );
    await device.unlockAudio();
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");
    await expect(device.welcome()).toHaveCount(0);
    await expect(device.poweringDownWindow()).toHaveCount(0);

    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "poweringDown");
    await expect(device.poweringDownWindow()).toContainText("Powering Down");
    await expect(device.lamp("power_led")).toHaveAttribute("data-lit", "true");
    await device.advance(POWERING_DOWN_MS - 1);
    await expect(device.poweringDownWindow()).toBeVisible();
    await device.advance(1);
    await expect(device.poweringDownWindow()).toHaveCount(0);
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");

    await device.pressPower();
    await expect(device.poweringDownWindow()).toBeVisible();
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "standby");
    await expect(device.poweringDownWindow()).toHaveCount(0);
    await expect(device.lamp("power_led")).toHaveAttribute("data-lit", "false");
    await expect(device.lamp("mains_led")).toHaveAttribute("data-lit", "true");
    await expect
      .poll(() => instructor.eventsOfType("powerChanged").map((entry) => entry.payload.on))
      .toEqual([true, false]);
  });

  test("B8-PWR-040 B8-PWR-041 B8-PWR-042 B8-PWR-043 B8-PWR-044 B8-PWR-046 B8-CTL-039 B8-CTL-054 PW10 PW11 PW12 PW13 PW15 mains off and on from the panel Monitor: noPower, the power-fail alarm with its flashing light, silencing by the knob, and the restart", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl, true);
    await page.setViewportSize(PANEL_VIEWPORT);
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    // The page clock of a device page is the clock of the whole context: the panel must be live before a device opens.
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    const device = await joinB8(page, started, "als-training");
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.list().getByText("Connected · off", { exact: true })).toBeVisible({
      timeout: JOIN_TIMEOUT_MS,
    });
    // The switch shows the condition of the instructor, which is not set yet: the first click sets mains on, which the device has already.
    await devices.mains().click();
    await expect(devices.mains()).toBeChecked();
    await expect(device.screen()).toHaveAttribute("data-power-state", "standby");

    // Standby without mains is noPower, and mains back is standby: nothing starts by itself.
    await devices.mains().click();
    await expect(device.screen()).toHaveAttribute("data-power-state", "noPower");
    await expect(device.lamp("mains_led")).toHaveAttribute("data-lit", "false");
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "noPower");
    await devices.mains().click();
    await expect(device.screen()).toHaveAttribute("data-power-state", "standby");
    await expect(device.lamp("mains_led")).toHaveAttribute("data-lit", "true");

    // A switched-on monitor loses mains: black, powerFail, the light flashes yellow 0.8 s on and 0.8 s off.
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");
    await expect(devices.list().getByText("Connected · on", { exact: true })).toBeVisible();
    // The server counts an action once per type and session time, so the frozen page clock moves between the two.
    await device.advance(100);
    await devices.mains().click();
    await expect(device.screen()).toHaveAttribute("data-power-state", "powerFail");
    await expect(device.screen()).toHaveAttribute("data-screen", "dark");
    await expect(device.lamp("power_led")).toHaveAttribute("data-lit", "false");
    await expect(device.lamp("mains_led")).toHaveAttribute("data-lit", "false");
    await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "true");
    await device.advance(800);
    await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "false");
    await device.advance(800);
    await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "true");
    await expect(device.lamp("alarm_light_left")).toHaveAttribute("data-lit", "false");

    // A knob press silences the alarm; the state stays powerFail, everything dark.
    await device.knob().click();
    await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "false");
    await expect(device.screen()).toHaveAttribute("data-power-state", "powerFail");

    // Mains back restarts the monitor by itself (instant start): on at once.
    await devices.mains().click();
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");
    await expect(device.lamp("power_led")).toHaveAttribute("data-lit", "true");
    await expect
      .poll(() => started.instructor.eventsOfType("powerChanged").map((entry) => entry.payload.on))
      .toEqual([true, false, true]);
  });

  test("B8-SET-001 B8-SET-002 B8-SET-021 B8-PWR-005 PW17 a profile applied while the monitor is on takes effect at the next switch-on: its instant start counts at once, the profile when the button switches on again", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl, true);
    await page.setViewportSize(PANEL_VIEWPORT);
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    // The page clock of a device page is the clock of the whole context: the panel must be live before a device opens.
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    const device = await joinB8(page, started, "factory");
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.list().getByText("Connected · off", { exact: true })).toBeVisible({
      timeout: JOIN_TIMEOUT_MS,
    });

    await device.pressPower();
    await advanceTogether(
      device,
      serverControl,
      BLACK_PHASE_MS + WELCOME_HALF_MS + WELCOME_REST_MS,
    );
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");

    await devices.setupProfile().selectOption("als-training");
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");

    await device.pressPower();
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "standby");
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");
    await expect(device.welcome()).toHaveCount(0);
  });
});

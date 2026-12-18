import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { setMains, startSession } from "../support/monitor-b8-steps.js";
import {
  advanceTogether,
  attachD3Ecg,
  attachD3Sensors,
  joinD3,
  openD3WithInstructor,
  setD3Battery,
} from "../support/monitor-d3-steps.js";

import type { MonitorD3Page } from "../pages/monitor-d3.page.js";

/** How long a device join and a following session:state may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** Viewport of the control panel in the journeys: the compact layout. */
const PANEL_VIEWPORT = { width: 1180, height: 820 } as const;

/** The start-up: the splash lasts this long, then the lamp test shows yellow 1 s and red 1 s (D3-PWR-010, D3-PWR-012). */
const BOOT_MS = 2000;
const LAMP_PHASE_MS = 1000;

/** The switch-off delay counts 10 s and the closing phase lasts 2.5 s (D3-PWR-020, D3-PWR-023). */
const COUNTDOWN_MS = 10_000;
const CLOSING_MS = 2500;

/** The `powerChanged` values the instructor has in the run record, oldest first. */
function powerChanges(
  instructor: Awaited<ReturnType<typeof openD3WithInstructor>>["instructor"],
): readonly boolean[] {
  return instructor.eventsOfType("powerChanged").map((entry) => entry.payload.on);
}

/** Switches the device on with a click on `Monitor` and runs it past the start-up and the lamp test. */
async function runMonitor(
  device: MonitorD3Page,
  serverControl: Parameters<typeof advanceTogether>[1],
): Promise<void> {
  await device.turnTo("Monitor");
  await advanceTogether(device, serverControl, BOOT_MS + 2 * LAMP_PHASE_MS);
  await expect(device.powerState()).toHaveAttribute("data-power-state", "on");
}

test.describe("MonitorD3 power journeys", () => {
  test("D3-PWR-001 D3-PWR-003 D3-PWR-010 D3-PWR-011 D3-PWR-012 D3-PWR-014 D3-PWR-019 D3-CTL-006 D3-CTL-060 D3-CTL-067 PW01 PW03 PW04 PW05 a click on Monitor switches on: the splash, the main screen after 2 s, the lamp test and powerChanged in the run record", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await expect(device.powerState()).toHaveAttribute("data-power-state", "off");
    await expect(device.knobCap()).toHaveAttribute("data-position", "off");
    await expect(device.knobCap()).toHaveAttribute("data-angle", "0");
    await device.unlockAudio();

    await device.turnTo("Monitor");
    await expect(device.powerState()).toHaveAttribute("data-power-state", "starting");
    await expect(device.powerState()).toHaveAttribute("data-screen", "splash");
    await expect(device.splash()).toContainText("MonitorD3");
    await expect(device.knobCap()).toHaveAttribute("data-position", "monitor");
    await expect(device.knobCap()).toHaveAttribute("data-angle", "315");
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-lit", "false");
    await expect.poll(() => powerChanges(instructor)).toEqual([true]);

    // Keys do nothing during the start-up (D3-PWR-014).
    await device.control("Charge").click();
    await device.control("Soft key 1").click();
    await expect(device.powerState()).toHaveAttribute("data-power-state", "starting");

    await advanceTogether(device, serverControl, BOOT_MS - 1);
    await expect(device.powerState()).toHaveAttribute("data-power-state", "starting");
    await advanceTogether(device, serverControl, 1);
    await expect(device.powerState()).toHaveAttribute("data-power-state", "on");
    await expect(device.powerState()).toHaveAttribute("data-screen", "main");
    await expect(device.splash()).toHaveCount(0);
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "yellow");
    await advanceTogether(device, serverControl, LAMP_PHASE_MS);
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "red");
    await advanceTogether(device, serverControl, LAMP_PHASE_MS);
    // The lamp test is over: the alarms drive the lamp (D3-ALM-110, D3-PWR-064). No patient is attached,
    // so the low technical alarm ECG Lead Off lights it steady yellow.
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "yellow");
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-lit", "true");
    expect(powerChanges(instructor)).toEqual([true]);
  });

  test("D3-CTL-060 D3-CTL-066 D3-CTL-075 D3-PWR-004 KN10 a click on AED from Monitor changes the mode without a switch-off: the key-row backlight goes off and the knob stands at 90 degrees", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await device.unlockAudio();
    await runMonitor(device, serverControl);
    for (const id of ["nibp", "alarmPause", "event", "menu"]) {
      await expect(device.keyLight(id)).toHaveAttribute("data-backlit", "true");
    }
    await device.turnTo("AED");
    await expect(device.knobCap()).toHaveAttribute("data-position", "aed");
    await expect(device.knobCap()).toHaveAttribute("data-angle", "90");
    for (const id of ["nibp", "alarmPause", "event", "menu"]) {
      await expect(device.keyLight(id)).toHaveAttribute("data-backlit", "false");
    }
    await expect(device.powerState()).toHaveAttribute("data-power-state", "on");
    expect(powerChanges(instructor)).toEqual([true]);
    await device.turnTo("Pacer");
    await expect(device.knobCap()).toHaveAttribute("data-angle", "45");
    await expect(device.keyLight("menu")).toHaveAttribute("data-backlit", "true");
  });

  test("D3-PWR-001 D3-PWR-020 D3-PWR-023 D3-PWR-024 D3-PWR-025 PW08 PW09 PW11 PW12 the switch-off: the 10 s countdown, the closing phase and powerChanged off at its start", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await device.unlockAudio();
    await runMonitor(device, serverControl);

    await device.turnTo("Off");
    await expect(device.powerState()).toHaveAttribute("data-power-state", "shuttingDown");
    await expect(device.powerState()).toHaveAttribute("data-screen", "countdown");
    await expect(device.countdown()).toContainText("System will shut down");
    await expect(device.countdownCount()).toHaveText("10 s");
    await expect(device.knobCap()).toHaveAttribute("data-angle", "0");
    await advanceTogether(device, serverControl, 1000);
    await expect(device.countdownCount()).toHaveText("9 s");
    await advanceTogether(device, serverControl, 8000);
    await expect(device.countdownCount()).toHaveText("1 s");
    expect(powerChanges(instructor)).toEqual([true]);

    await advanceTogether(device, serverControl, COUNTDOWN_MS - 9000);
    await expect(device.powerState()).toHaveAttribute("data-screen", "closing");
    await expect(device.closing()).toHaveText("Shutting down...");
    await expect.poll(() => powerChanges(instructor)).toEqual([true, false]);
    await advanceTogether(device, serverControl, CLOSING_MS);
    await expect(device.powerState()).toHaveAttribute("data-power-state", "off");
    await expect(device.powerState()).toHaveAttribute("data-screen", "dark");
    await expect(device.lamp("ledBattery")).toHaveAttribute("data-lit", "true");
  });

  test("D3-PWR-022 D3-PWR-083 PW10 a turn to a mode during the countdown cancels the switch-off: the main screen is back without a start-up and without a second powerChanged", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await device.unlockAudio();
    await runMonitor(device, serverControl);
    await device.turnTo("Off");
    await advanceTogether(device, serverControl, 3000);
    await expect(device.countdownCount()).toHaveText("7 s");
    await device.turnTo("Pacer");
    await expect(device.powerState()).toHaveAttribute("data-power-state", "on");
    await expect(device.powerState()).toHaveAttribute("data-screen", "main");
    await expect(device.splash()).toHaveCount(0);
    // The alarms start fresh when the turn back ends the countdown (D3-ALM-211): the lead-off alarm of the
    // Pacer mode lights the lamp in its first phase.
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-lit", "true");
    await expect(device.knobCap()).toHaveAttribute("data-position", "pacer");
    await advanceTogether(device, serverControl, 15_000);
    await expect(device.powerState()).toHaveAttribute("data-power-state", "on");
    expect(powerChanges(instructor)).toEqual([true]);
  });

  test("D3-PWR-016 PW07 a turn to Off during the start-up abandons it at once: dark, off, powerChanged off", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await device.unlockAudio();
    await device.turnTo("AED");
    await expect(device.powerState()).toHaveAttribute("data-power-state", "starting");
    // The server counts an action once per type and session time, so the clocks move between the two turns.
    await advanceTogether(device, serverControl, 500);
    await device.turnTo("Off");
    await expect(device.powerState()).toHaveAttribute("data-power-state", "off");
    await expect(device.powerState()).toHaveAttribute("data-screen", "dark");
    await expect.poll(() => powerChanges(instructor)).toEqual([true, false]);
  });

  test("D3-PWR-040 D3-PWR-031 D3-PWR-033 D3-PWR-034 D3-PWR-060 D3-PWR-061 D3-PWR-063 PW14 PW15 mains and the battery from the panel Monitor: the indicators, the loss of power and the restart", async ({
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
    const device = await joinD3(page, started, "als-training");
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.list().getByText("Connected · off", { exact: true })).toBeVisible({
      timeout: JOIN_TIMEOUT_MS,
    });
    await expect(device.lamp("ledAc")).toHaveAttribute("data-lit", "true");
    await expect(device.lamp("ledBattery")).toHaveAttribute("data-lit", "true");
    await expect(device.lamp("ledOk")).toHaveAttribute("data-lit", "true");

    // The switch shows the condition of the instructor, which is not set yet: the first click sets mains on, which the profile has already.
    await devices.mains().click();
    await expect(devices.mains()).toBeChecked();
    await expect(device.lamp("ledAc")).toHaveAttribute("data-lit", "true");
    await devices.mains().click();
    await expect(device.lamp("ledAc")).toHaveAttribute("data-lit", "false");
    await expect(device.lamp("ledOk")).toHaveAttribute("data-lit", "false");
    await expect(device.lamp("ledBattery")).toHaveAttribute("data-lit", "false");
    await devices.mains().click();
    await expect(device.lamp("ledAc")).toHaveAttribute("data-lit", "true");

    await device.turnTo("Monitor");
    await advanceTogether(device, serverControl, BOOT_MS + 2 * LAMP_PHASE_MS);
    await expect(devices.list().getByText("Connected · on", { exact: true })).toBeVisible();
    // On battery only the device goes on, and ledBattery shows the battery in use.
    await devices.mains().click();
    await expect(device.powerState()).toHaveAttribute("data-power-state", "on");
    await expect(device.lamp("ledAc")).toHaveAttribute("data-lit", "false");
    await expect(device.lamp("ledBattery")).toHaveAttribute("data-lit", "true");
    await expect(device.lamp("ledBattery")).toHaveAttribute("data-colour", "green");

    // The last source goes away: dark at once, powerChanged off, and the knob stays at Monitor.
    await advanceTogether(device, serverControl, 100);
    await devices.slotBattery("Battery").selectOption("0");
    await expect(device.powerState()).toHaveAttribute("data-power-state", "noPower");
    await expect(device.powerState()).toHaveAttribute("data-screen", "dark");
    await expect(device.knobCap()).toHaveAttribute("data-position", "monitor");
    await expect.poll(() => powerChanges(started.instructor)).toEqual([true, false]);

    // Power returns less than 60 s later: the device restarts by itself with the start-up and a new powerChanged on.
    await advanceTogether(device, serverControl, 1000);
    await devices.slotBattery("Battery").selectOption("50");
    await expect(device.powerState()).toHaveAttribute("data-power-state", "starting");
    await expect.poll(() => powerChanges(started.instructor)).toEqual([true, false, true]);
    await advanceTogether(device, serverControl, BOOT_MS);
    await expect(device.powerState()).toHaveAttribute("data-power-state", "on");
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "yellow");
  });

  test("D3-SET-001 D3-SET-003 D3-SET-040 D3-SET-041 PW23 a profile applied while the device is on is named as pending and takes effect at the next switch-on; its simulation fields apply at once", async ({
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
    const device = await joinD3(page, started, "factory");
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.list().getByText("Connected · off", { exact: true })).toBeVisible({
      timeout: JOIN_TIMEOUT_MS,
    });
    await device.turnTo("Monitor");
    await advanceTogether(device, serverControl, BOOT_MS + 2 * LAMP_PHASE_MS);
    await expect(device.powerState()).toHaveAttribute("data-power-state", "on");

    await devices.setupProfile().selectOption("aed-training");
    await expect(devices.controlledRow()).toContainText("after power-on");
    await expect(device.powerState()).toHaveAttribute("data-power-state", "on");
    // The simulation group applies at once: aed-training has mains on, the factory profile has it off.
    await expect(device.lamp("ledAc")).toHaveAttribute("data-lit", "true");

    await device.turnTo("Off");
    await advanceTogether(device, serverControl, COUNTDOWN_MS + CLOSING_MS);
    await expect(device.powerState()).toHaveAttribute("data-power-state", "off");
    await device.turnTo("Monitor");
    await expect(device.powerState()).toHaveAttribute("data-power-state", "starting");
    await expect(devices.controlledRow()).not.toContainText("after power-on");
  });

  test("D3-PWR-062 D3-SET-035 D3-PWR-063 the device without a battery on mains: the red cross flashes 0.5 s on and 0.5 s off and the green tick is unlit", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await setD3Battery(instructor, "absent");
    await expect(device.lamp("ledService")).toHaveAttribute("data-lit", "true");
    await expect(device.lamp("ledOk")).toHaveAttribute("data-lit", "false");
    await expect(device.lamp("ledBattery")).toHaveAttribute("data-lit", "false");
    await device.advance(500);
    await expect(device.lamp("ledService")).toHaveAttribute("data-lit", "false");
    await device.advance(500);
    await expect(device.lamp("ledService")).toHaveAttribute("data-lit", "true");
    await setD3Battery(instructor, 80);
    await expect(device.lamp("ledService")).toHaveAttribute("data-lit", "false");
    await expect(device.lamp("ledOk")).toHaveAttribute("data-lit", "true");
    await expect(device.lamp("ledBattery")).toHaveAttribute("data-colour", "amber");
  });

  test("D3-PWR-044 D3-PWR-045 D3-PWR-046 D3-PWR-050 mains off with a battery of 5 % gives Low Battery, 2 % the depleted dialog over the main screen, which takes no input and goes with mains", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    // The cable and the sensors are on, so that no other technical message stands beside Low Battery.
    await attachD3Ecg(instructor);
    await attachD3Sensors(instructor);
    await runMonitor(device, serverControl);
    await setMains(instructor, false);
    await setD3Battery(instructor, 5);
    await advanceTogether(device, serverControl, LAMP_PHASE_MS);
    await expect(device.part("tech-alarm-text")).toHaveText("Low Battery");
    await expect(device.dialog()).toHaveCount(0);

    await setD3Battery(instructor, 2);
    await advanceTogether(device, serverControl, LAMP_PHASE_MS);
    // The screen breaks the text into lines, so the line ends carry no space.
    await expect(device.dialog()).toContainText(
      /Battery Depleted! System will shut down\s*immediately\. Connect to AC mains or\s*replace battery\./u,
    );
    await expect(device.dialog()).toHaveAttribute("data-password", "false");
    // The dialog takes no input: a key acts as without it, and the mode change keeps the dialog (D3-PWR-046).
    await device.pressKey("Menu");
    await expect(device.panel()).toBeVisible();
    await device.pressKey("Menu");
    await device.turnTo("Manual Defib");
    await advanceTogether(device, serverControl, LAMP_PHASE_MS);
    await expect(device.dialog()).toContainText("Battery Depleted!");

    // Mains comes back: the dialog goes at once and the main screen stays (D3-PWR-046).
    await setMains(instructor, true);
    await advanceTogether(device, serverControl, LAMP_PHASE_MS);
    await expect(device.dialog()).toHaveCount(0);
    await expect(device.powerState()).toHaveAttribute("data-power-state", "on");
  });
});

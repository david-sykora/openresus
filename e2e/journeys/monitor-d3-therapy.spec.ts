import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { startSession } from "../support/monitor-b8-steps.js";
import {
  advanceInSteps,
  advanceTogether,
  attachD3Ecg,
  attachD3Sensors,
  joinD3,
  openD3WithInstructor,
  setD3TherapyCable,
} from "../support/monitor-d3-steps.js";

import type { MonitorD3Page } from "../pages/monitor-d3.page.js";
import type { InstructorConnection } from "../support/instructor-connection.js";

/** The start-up: the splash lasts 2.0 s, the lamp test 2 x 1.0 s (D3-PWR-010, D3-PWR-012). */
const BOOT_MS = 2000;

/** The lamp test after the start-up: 1.0 s yellow, 1.0 s red (D3-PWR-012). */
const LAMP_TEST_MS = 2000;

/** A time well away from the whole seconds of the clock. */
const OFF_EDGE_MS = 400;

/** The control panel of the instructor is read at a width that shows both columns of the run screen. */
const PANEL_VIEWPORT = { width: 1180, height: 820 } as const;

/** The device joins the session within this time. */
const JOIN_TIMEOUT_MS = 20_000;

/** The sweeps are drawn in steps, as on a running device. */
const STEP_MS = 400;

/** The charge time of 1 J and of 200 J (D3-MAN-029) with a margin for the next step. */
const CHARGE_1_J_MS = 400;
const CHARGE_200_J_MS = 3000;

/** The steps of `energyDown` from the default 200 J to 1 J (D3-MAN-016). */
const STEPS_200_TO_1 = 18;

type ServerControl = Parameters<typeof advanceTogether>[1];

/** Switches the device on into Manual Defib mode with the pads and the 3-wire cable on the patient and runs past the start-up. */
async function manualWithPads(
  device: MonitorD3Page,
  instructor: InstructorConnection,
  serverControl: ServerControl,
): Promise<void> {
  await attachD3Ecg(instructor);
  await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
  await device.turnTo("Manual Defib");
  await advanceInSteps(device, serverControl, BOOT_MS + OFF_EDGE_MS, STEP_MS);
  await expect(device.powerState()).toHaveAttribute("data-screen", "main");
}

test.describe("MonitorD3 manual defibrillation journeys", () => {
  test("D3-MAN-017 D3-MAN-025 D3-MAN-033 D3-MAN-043 D3-MAN-044 D3-MAN-047 D3-MAN-059 a manual shock at 1 J reaches the session log as defibrillate with energyJ 1 and the device shows Shock Delivered, 1.0 J Delivered and the counter 1", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await manualWithPads(device, instructor, serverControl);
    await expect(device.part("therapy-line-prompt")).toHaveText("Select Energy: (J)");
    await expect(device.part("window-text-energy")).toHaveText("200");
    for (let step = 0; step < STEPS_200_TO_1; step += 1) {
      await device.pressKey("Energy down");
    }
    await expect(device.part("window-text-energy")).toHaveText("1");
    await expect(device.part("energy-line-value")).toHaveText("1J");

    await device.pressKey("Charge");
    await expect(device.part("therapy-line-prompt")).toHaveText("Charging to 1 J");
    await advanceInSteps(device, serverControl, CHARGE_1_J_MS, STEP_MS);
    await expect(device.part("therapy-line-prompt")).toHaveText([
      "Do Not Touch Patient!",
      "Press Shock Button",
    ]);

    await device.pressKey("Shock");
    await expect.poll(() => instructor.eventsOfType("defibrillate")).toHaveLength(1);
    const [shock] = instructor.eventsOfType("defibrillate");
    expect(shock?.source).toBe("device");
    expect(shock?.payload).toMatchObject({ energyJ: 1, synchronized: false, shockNumber: 1 });
    await expect(device.part("therapy-line-prompt")).toHaveText("Shock Delivered");
    await expect(device.part("therapy-line-note")).toHaveText("1.0 J Delivered");
    await expect(device.part("shock-line-value")).toHaveText("1");
  });

  test("D3-MAN-007 D3-MAN-038 D3-MAN-041 D3-MAN-060 Disarm removes the charge with Charge Removed and sends no defibrillate", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await manualWithPads(device, instructor, serverControl);
    await device.pressKey("Charge");
    await advanceInSteps(device, serverControl, CHARGE_200_J_MS, STEP_MS);
    await expect(device.softLabel(1)).toContainText("Disarm");
    await device.pressKey("Soft key 1");
    await expect(device.part("therapy-line-prompt")).toHaveText("Charge Removed");
    await advanceInSteps(device, serverControl, STEP_MS, STEP_MS);
    expect(instructor.eventsOfType("defibrillate")).toHaveLength(0);
  });

  test("D3-SYN-001 D3-SYN-002 D3-SYN-004 D3-SYN-013 D3-SYN-016 D3-SYN-017 D3-SYN-020 Enter Sync and Confirm send syncChanged; a held Shock sends a synchronised defibrillate at the next R wave and sync goes off", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await manualWithPads(device, instructor, serverControl);
    await device.pressKey("Soft key 2");
    await expect(device.dialog()).toBeVisible();
    await expect(device.dialog()).toContainText("Are you sure to enter [SYNC]?");
    await device.pressKey("Soft key 2");
    await expect(device.dialog()).toHaveCount(0);
    await expect(device.part("sync-label")).toBeVisible();
    await expect.poll(() => instructor.eventsOfType("syncChanged")).toHaveLength(1);
    expect(instructor.eventsOfType("syncChanged")[0]?.payload).toMatchObject({ on: true });

    await device.pressKey("Charge");
    await advanceInSteps(device, serverControl, CHARGE_200_J_MS, STEP_MS);
    await device.holdKey("Shock");
    await advanceInSteps(device, serverControl, 1600, 100);
    await device.releaseKey();
    await expect.poll(() => instructor.eventsOfType("defibrillate")).toHaveLength(1);
    expect(instructor.eventsOfType("defibrillate")[0]?.payload).toMatchObject({
      energyJ: 200,
      synchronized: true,
      shockNumber: 1,
    });
    await expect.poll(() => instructor.eventsOfType("syncChanged")).toHaveLength(2);
    expect(instructor.eventsOfType("syncChanged")[1]?.payload).toMatchObject({ on: false });
    await expect(device.part("sync-label")).toHaveCount(0);
  });

  test("D3-MAN-017 D3-MAN-059 the instructor's status shows the mode Manual and the selected energy, which follows the energy keys", async ({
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
    await attachD3Ecg(started.instructor);
    await started.instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    await device.turnTo("Manual Defib");
    await advanceTogether(device, serverControl, BOOT_MS + OFF_EDGE_MS);
    await expect(devices.controlledRow()).toContainText("Manual · 200 J", {
      timeout: JOIN_TIMEOUT_MS,
    });
    await device.pressKey("Energy up");
    await expect(devices.controlledRow()).toContainText("Manual · 300 J", {
      timeout: JOIN_TIMEOUT_MS,
    });
  });

  test("D3-ALM-071 D3-MAN-053 D3-SET-042 the instructor condition therapyCable off gives Pads/Paddles Off in Monitor mode with the Pads source", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await attachD3Ecg(instructor);
    await attachD3Sensors(instructor);
    await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    await device.turnTo("Monitor");
    await advanceInSteps(device, serverControl, BOOT_MS + OFF_EDGE_MS + LAMP_TEST_MS, STEP_MS);
    await expect(device.powerState()).toHaveAttribute("data-screen", "main");
    await device.pressKey("Lead Select");
    await device.pressKey("Lead Select");
    await expect(device.ecgLabel("lead-label")).toHaveText("Pads");
    await advanceInSteps(device, serverControl, 2000, STEP_MS);
    await expect(device.part("tech-alarm-area")).toHaveCount(0);

    await setD3TherapyCable(instructor, false);
    await advanceInSteps(device, serverControl, 2000, STEP_MS);
    await expect(device.part("tech-alarm-text")).toHaveText("Pads/Paddles Off");
    await setD3TherapyCable(instructor, true);
    await advanceInSteps(device, serverControl, 2000, STEP_MS);
    await expect(device.part("tech-alarm-area")).toHaveCount(0);
  });
});

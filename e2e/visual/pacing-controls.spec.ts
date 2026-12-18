import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PacingDialogPage } from "../pages/pacing-card.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { startPacer, startPacingScene } from "../support/pacing-steps.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** The current of the tablet: it reaches the capture threshold of 70 mA of the starting patient. */
const CAPTURING_CURRENT_MA = 70;

test.beforeEach(() => {
  requireVisualContainer();
});

/** Opens the device page of the session and boots it; the page clock of the context is paused from here on. */
async function bootedDevice(page: Page, session: TestSession): Promise<MonitorL15Page> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  const device = new MonitorL15Page(devicePage);
  await device.open(session.sessionCode);
  return device;
}

/** Ticks the server until the patient is captured by the pacing, which only a patient tick decides. */
async function waitForCapture(session: TestSession, serverControl: ServerControl): Promise<void> {
  await expect
    .poll(async () => {
      await serverControl.advanceClock(PATIENT_TICK_MS);
      return session.instructor.snapshot()?.flags.pacingCaptured;
    })
    .toBe(true);
}

/** Opens the panel in Czech with the clock paused, on the run screen at 1180 x 820, with "Advanced" open. */
async function openPatientTab(page: Page, session: TestSession): Promise<PatientTabPage> {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await patient.openAdvanced();
  return patient;
}

test("MX-32 pacing-collapsed baseline: nothing paces, the row Pacing is the last block of the open Advanced", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const patient = await openPatientTab(page, session);
  await expect(patient.pacingRow()).toHaveAccessibleName(
    "Stimulace · práh 70 mA · mechanické zachycení ano",
  );
  await patient.pacingRow().scrollIntoViewIfNeeded();
  await expect(patient.pacingRow()).toBeInViewport({ ratio: 1 });
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "pacing-collapsed", APP_SCREENSHOT_SIZES.compact);

  await page.setViewportSize(APP_SCREENSHOT_SIZES.large);
  await expect(patient.pacingRow()).toHaveAccessibleName(
    "Stimulace · práh 70 mA · mechanické zachycení ano",
  );
  await patient.pacingRow().scrollIntoViewIfNeeded();
  await expect(patient.pacingRow()).toBeInViewport({ ratio: 1 });
  await expectAppScreenshot(page, "pacing-collapsed", APP_SCREENSHOT_SIZES.large);
});

test("MX-34 pacing-captured baseline: a device paces with capture, the chip is in the header and the row Pacing in the open Advanced", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await session.instructor.command({ type: "startRun" });
  const device = await bootedDevice(page, session);
  await startPacingScene(device, session.instructor);
  await startPacer(device, session.instructor, serverControl, CAPTURING_CURRENT_MA);
  await waitForCapture(session, serverControl);

  const patient = await openPatientTab(page, session);
  const pacing = new PacingDialogPage(page);
  await expect(pacing.chip()).toBeVisible();
  // The dialog never opens by itself.
  await expect(pacing.dialog()).toHaveCount(0);
  await patient.pacingRow().scrollIntoViewIfNeeded();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "pacing-captured", APP_SCREENSHOT_SIZES.compact);

  await page.setViewportSize(APP_SCREENSHOT_SIZES.large);
  await expect(pacing.chip()).toBeVisible();
  await patient.pacingRow().scrollIntoViewIfNeeded();
  await expectAppScreenshot(page, "pacing-captured", APP_SCREENSHOT_SIZES.large);
});

test("MX-33 MX-34 pacing-dialog baseline: a tap on the chip opens the Pacing dialog with the readout of the device, the capture line and the controls", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await session.instructor.command({ type: "startRun" });
  const device = await bootedDevice(page, session);
  await startPacingScene(device, session.instructor);
  await startPacer(device, session.instructor, serverControl, CAPTURING_CURRENT_MA);
  await waitForCapture(session, serverControl);

  await openPatientTab(page, session);
  const pacing = new PacingDialogPage(page);
  await pacing.chip().click();

  await expect(pacing.dialog()).toBeVisible();
  await expect(pacing.captureLine()).toHaveText("Zachyceno mechanicky");
  await expect(pacing.readout("MonitorL15 · Demand · 70/min · 70 mA")).toBeVisible();
  await expect(pacing.apply()).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "pacing-dialog", APP_SCREENSHOT_SIZES.compact);
});

test("device-row-sync baseline: the SYNC badge in the row of the device", async ({
  page,
  session,
}) => {
  test.setTimeout(120_000);
  await session.instructor.command({ type: "startRun" });
  const device = await bootedDevice(page, session);
  await device.boot();
  await device.press("SYNC");
  await expect.poll(() => session.instructor.eventsOfType("syncChanged")).toHaveLength(1);

  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const devices = new DeviceTabPage(page);
  await devices.openPanel();
  await expect(devices.controlledRow().getByText("SYNC", { exact: true })).toBeVisible();
  await expect(devices.setupProfile()).toHaveValue("factory");
  await expect(page.getByRole("option", { name: "Tovární" })).toBeAttached();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "device-row-sync", APP_SCREENSHOT_SIZES.compact);

  await page.setViewportSize(APP_SCREENSHOT_SIZES.large);
  await expect(devices.controlledRow().getByText("SYNC", { exact: true })).toBeVisible();
  await expectAppScreenshot(page, "device-row-sync", APP_SCREENSHOT_SIZES.large);
});

test("device-row-pacer baseline: the PACER badge in the row of the device", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await session.instructor.command({ type: "startRun" });
  const device = await bootedDevice(page, session);
  await startPacingScene(device, session.instructor);
  await startPacer(device, session.instructor, serverControl, CAPTURING_CURRENT_MA);

  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const devices = new DeviceTabPage(page);
  await devices.openPanel();
  await expect(devices.controlledRow().getByText("PACER 70/70", { exact: true })).toBeVisible();
  await expect(devices.setupProfile()).toHaveValue("factory");
  await expect(page.getByRole("option", { name: "Tovární" })).toBeAttached();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "device-row-pacer", APP_SCREENSHOT_SIZES.compact);

  await page.setViewportSize(APP_SCREENSHOT_SIZES.large);
  await expect(devices.controlledRow().getByText("PACER 70/70", { exact: true })).toBeVisible();
  await expectAppScreenshot(page, "device-row-pacer", APP_SCREENSHOT_SIZES.large);
});

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { NibpGroupPage } from "../pages/nibp-group.page.js";
import { runDeviceStateScene } from "../support/device-state-steps.js";
import { joinedDeviceId, startNibpScene } from "../support/nibp-steps.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { Page } from "@playwright/test";

test.beforeEach(() => {
  requireVisualContainer();
});

/** Opens the device page of the session; the page clock of the context is paused from here on. */
async function openDevicePage(page: Page, session: TestSession): Promise<MonitorL15Page> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  const device = new MonitorL15Page(devicePage);
  await device.open(session.sessionCode);
  return device;
}

/** Opens the panel in Czech with the clock paused at 1180 x 820. */
async function openPanel(page: Page, session: TestSession): Promise<void> {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
}

test("MX-65 desk-nibp-dialog baseline: the dialog of NIBP with a failure armed and a measurement running", async ({
  page,
  session,
}) => {
  test.setTimeout(120_000);
  await session.instructor.command({ type: "startRun" });
  const device = await openDevicePage(page, session);
  await startNibpScene(device, session.instructor);
  await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
  await session.instructor.command({
    type: "setNextNibpFailure",
    deviceInstanceId: joinedDeviceId(session.instructor),
    kind: "motion",
  });
  // The page clock of the tablet stops here, so the measurement stays under way.
  await device.press("NIBP");

  await openPanel(page, session);
  const nibp = new NibpGroupPage(page);
  await nibp.open();
  await expect(nibp.armSelect()).toHaveValue("motion");
  await expect(nibp.measuringLine()).toBeVisible();
  await expect(nibp.failNow()).toBeEnabled();

  // The dialog is whole inside the window, and the document does not scroll.
  const box = await nibp.group().boundingBox();
  const viewport = APP_SCREENSHOT_SIZES.compact;
  expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(viewport.height);
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-nibp-dialog", APP_SCREENSHOT_SIZES.compact);
});

test("debriefing-device-state-rows baseline: PACER, capture, SYNC and a failed NIBP of the tablet", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(240_000);
  await session.instructor.command({ type: "startRun" });
  const device = await openDevicePage(page, session);
  await runDeviceStateScene(session, serverControl, device);

  await openPanel(page, session);
  const debriefing = new DebriefingPage(page);
  await debriefing.openFrame();
  await debriefing.showChronology();
  await expect(debriefing.entry("Stimulace zahájena · Na vyžádání · 70/min · 10 mA")).toBeVisible();
  await expect(debriefing.entry("Stimulace ustálena · Na vyžádání · 70/min · 20 mA")).toBeVisible();
  await expect(debriefing.entry("Stimulace ukončena")).toBeVisible();
  await expect(debriefing.entry("Sync zapnut")).toBeVisible();
  await expect(debriefing.entry("NIBP selhalo: Pohyb")).toBeVisible();
  await expect(debriefing.entry(/Zachycení (mechanické|elektrické)/u)).toContainText("pacient");
  // The list is longer than the window: it starts at the first pacing row, so the rows of the tablet fill the image.
  await debriefing.entry("Stimulace změněna · Na vyžádání · 70/min · 0 mA").evaluate((row) => {
    row.scrollIntoView({ block: "start" });
  });
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "debriefing-device-state-rows", APP_SCREENSHOT_SIZES.compact);
});

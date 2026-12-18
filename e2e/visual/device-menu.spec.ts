import { expect, test } from "../fixtures/test.js";
import { DeviceMenuPage } from "../pages/device-menu.page.js";
import {
  LANDSCAPE_VIEWPORT,
  MonitorG1Page,
  PORTRAIT_VIEWPORT,
  startMonitorG1Session,
} from "../pages/monitor-g1.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { requireVisualContainer } from "./visual-support.js";

import type { MenuViewport } from "../pages/device-menu.page.js";
import type { Page } from "@playwright/test";

/** The most that may differ from a baseline: 0.1 % of the pixels, as for the other devices. */
const MAX_DIFF_PIXEL_RATIO = 0.001;

/** The window of the MonitorL15 baselines (the stage at scale 1) and of the phone sheet (the stage letterboxed). */
const FULL_HD: MenuViewport = { width: 1920, height: 1080 };
const PHONE: MenuViewport = { width: 390, height: 844 };

test.beforeEach(() => {
  requireVisualContainer();
});

/**
 * Compares the whole viewport with the baseline `device-menu-<name>-<width>x<height>.png`. The new
 * baselines show the menu button, so no screenshot stylesheet hides it (DM-15, DM-16).
 */
async function expectMenuBaseline(page: Page, name: string, viewport: MenuViewport): Promise<void> {
  await expect(page).toHaveScreenshot(
    `device-menu-${name}-${String(viewport.width)}x${String(viewport.height)}.png`,
    { animations: "disabled", maxDiffPixelRatio: MAX_DIFF_PIXEL_RATIO },
  );
}

/** The page objects of an opened MonitorL15 page. */
interface OpenedLayout {
  readonly menu: DeviceMenuPage;
  readonly device: MonitorL15Page;
}

/**
 * Opens a MonitorL15 with the page clock paused (its screen is switched off, so nothing moves), the
 * mouse out of the way and the sound hint gone, and returns the page objects.
 */
async function openLayout(page: Page, sessionCode: string): Promise<OpenedLayout> {
  const device = new MonitorL15Page(page);
  await device.open(sessionCode);
  await device.unlockAudio();
  return { menu: new DeviceMenuPage(page), device };
}

test.describe("device menu baselines", () => {
  test("DM-16 DM-01 DM-02 device-menu-rest baseline at 1920 x 1080: the button at rest in the bottom-left corner of a MonitorL15 page", async ({
    page,
    session,
  }) => {
    const { menu } = await openLayout(page, session.sessionCode);
    await expect(menu.button()).toBeVisible();
    await expectMenuBaseline(page, "rest", FULL_HD);
  });

  test("DM-16 DM-03 DM-04 DM-05 device-menu-open baseline at 1920 x 1080: the centred dialog with the training line and the four rows", async ({
    page,
    session,
  }) => {
    const { menu } = await openLayout(page, session.sessionCode);
    await menu.openMenu();
    await page.mouse.move(2, 2);
    await expectMenuBaseline(page, "open", FULL_HD);
  });

  test("DM-16 DM-06 DM-07 device-menu-sound-off baseline at 1920 x 1080: the switch at Off and the text Sound off at the top right", async ({
    page,
    session,
  }) => {
    const { menu } = await openLayout(page, session.sessionCode);
    await menu.openMenu();
    await menu.soundSwitch().click();
    await expect(menu.soundOffText()).toBeVisible();
    await page.mouse.move(2, 2);
    await expectMenuBaseline(page, "sound-off", FULL_HD);
  });

  test("DM-16 DM-10 device-menu-leave baseline at 1920 x 1080: the confirmation of Leave training", async ({
    page,
    session,
  }) => {
    const { menu } = await openLayout(page, session.sessionCode);
    await menu.openMenu();
    await menu.action("Leave training").click();
    await expect(menu.confirmation()).toBeVisible();
    await page.mouse.move(2, 2);
    await expectMenuBaseline(page, "leave", FULL_HD);
  });

  test("DM-16 DM-11 device-menu-left baseline at 1920 x 1080: the page Disconnected from the training", async ({
    page,
    session,
  }) => {
    const { menu } = await openLayout(page, session.sessionCode);
    await menu.openMenu();
    await menu.action("Leave training").click();
    await menu.action("Leave").click();
    await expect(menu.leftHeading()).toBeVisible();
    await page.mouse.move(2, 2);
    await expectMenuBaseline(page, "left", FULL_HD);
  });

  test("DM-16 DM-03 device-menu-sheet baseline at 390 x 844: the menu as a bottom sheet over the letterboxed MonitorL15", async ({
    page,
    session,
  }) => {
    const { menu } = await openLayout(page, session.sessionCode);
    await page.setViewportSize(PHONE);
    await menu.waitForStageScale(PHONE);
    await menu.openMenu();
    await page.mouse.move(2, 2);
    await expectMenuBaseline(page, "sheet", PHONE);
  });

  test("DM-16 DM-13 device-menu-g1 baseline at 1280 x 720: the button at rest over the bottom-left corner of the MonitorG1 landscape stage", async ({
    page,
    serverControl,
  }) => {
    const started = await startMonitorG1Session(page, serverControl, false);
    const device = new MonitorG1Page(page);
    await device.open(started.created.sessionCode, LANDSCAPE_VIEWPORT);
    await expect(device.region("defi.status")).toHaveText("Attach the pads");
    await device.dismissSoundHint();
    await expect(new DeviceMenuPage(page).button()).toBeVisible();
    await expectMenuBaseline(page, "g1", LANDSCAPE_VIEWPORT);
  });

  test("DM-25 DM-24 device-menu-g1-portrait baseline at 390 x 844: the portrait stage scaled above the free bar, the button at rest in the bar", async ({
    page,
    serverControl,
  }) => {
    const started = await startMonitorG1Session(page, serverControl, false);
    const device = new MonitorG1Page(page);
    await device.open(started.created.sessionCode, PORTRAIT_VIEWPORT);
    await expect(device.region("defi.status")).toHaveText("Attach the pads");
    await device.dismissSoundHint();
    await expect(new DeviceMenuPage(page).button()).toBeVisible();
    await expectMenuBaseline(page, "g1-portrait", PORTRAIT_VIEWPORT);
  });

  test("DM-25 DM-03 device-menu-g1-portrait-sheet baseline at 390 x 844: the menu as a bottom sheet over the MonitorG1 portrait stage", async ({
    page,
    serverControl,
  }) => {
    const started = await startMonitorG1Session(page, serverControl, false);
    const device = new MonitorG1Page(page);
    await device.open(started.created.sessionCode, PORTRAIT_VIEWPORT);
    await expect(device.region("defi.status")).toHaveText("Attach the pads");
    await device.dismissSoundHint();
    const menu = new DeviceMenuPage(page);
    await menu.openMenu();
    await page.mouse.move(2, 2);
    await expectMenuBaseline(page, "g1-portrait-sheet", PORTRAIT_VIEWPORT);
  });
});

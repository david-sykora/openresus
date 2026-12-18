import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceSettingsPage } from "../pages/device-settings.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { Page } from "@playwright/test";

test.beforeEach(() => {
  requireVisualContainer();
});

/** Joins a MonitorL15 page to the session so the settings editor has an instance to edit. */
async function joinDevice(
  page: Page,
  sessionCode: string,
  joined: () => string | undefined,
): Promise<void> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  await new MonitorL15Page(devicePage).open(sessionCode);
  await expect.poll(joined).toBeDefined();
}

test("L15-SET-210 settings baseline: aed-training, two changes, the manual group", async ({
  page,
  session,
}) => {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await session.instructor.command({ type: "startRun" });
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await joinDevice(page, session.sessionCode, () => session.instructor.deviceInstanceId());
  await new DeviceTabPage(page).openPanel();
  const settings = new DeviceSettingsPage(page);
  await settings.open();
  await settings.profileSelect().selectOption({ label: "Výcvik AED" });
  await expect(settings.derivedCard()).toContainText("AED");
  await settings.shortcut("Manuální").click();
  await settings.openGroup("Manuální režim");
  await settings.field("manual.syncAfterShock").getByRole("button").click();
  await expect(settings.summary()).toContainText("2 změny");
  await expect(settings.field("manual.manualAccess").getByText("• změněno")).toBeVisible();
  // The top of the editor: the profile, the derived mode and the group with its changes.
  await panel.content().evaluate((content) => {
    content.scrollTo(0, 0);
  });
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "settings", APP_SCREENSHOT_SIZES.compact);
  // The changed field of the manual group, with its "changed" mark.
  await settings.field("manual.manualAccess").scrollIntoViewIfNeeded();
  await expectAppScreenshot(page, "settings-changed", APP_SCREENSHOT_SIZES.compact);
});

test("settings-split baseline: the editor at the large size, one change", async ({
  page,
  session,
}) => {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await session.instructor.command({ type: "startRun" });
  await page.setViewportSize(APP_SCREENSHOT_SIZES.large);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await joinDevice(page, session.sessionCode, () => session.instructor.deviceInstanceId());
  await new DeviceTabPage(page).openPanel();
  const settings = new DeviceSettingsPage(page);
  await settings.open();
  await settings.profileSelect().selectOption({ label: "Výcvik AED" });
  await expect(settings.derivedCard()).toContainText("AED");
  await settings.shortcut("Manuální").click();
  await expect(settings.summary()).toContainText("1 změna");
  await expectAppScreenshot(page, "settings-split", APP_SCREENSHOT_SIZES.large);
});

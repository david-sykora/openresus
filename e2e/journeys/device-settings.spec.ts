import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceSettingsPage } from "../pages/device-settings.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { PREVIEW_ORIGIN } from "../support/e2e-addresses.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { joinC3, openDevicesTab, startSession } from "../support/monitor-c3-journey-steps.js";
import { VALUES_SETTLE_MS, startMonitoring } from "../support/monitoring-setup.js";

import type { Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const LARGE = { width: 1920, height: 1080 } as const;

/** Time ON is held to turn the device off (L15-PWR-002). */
const OFF_HOLD_MS = 2_000;
/** An off time that is long enough to take the pending profile (L15-PWR-005). */
const LONG_OFF_MS = 30_000;

/** Opens a MonitorL15 page that has joined the session and the control panel with the panel "Monitor" open. */
async function openPanelWithDevice(
  page: Page,
  sessionId: string,
  token: string,
): Promise<DeviceTabPage> {
  const panel = new ControlPanelPage(page);
  await panel.open(sessionId, token);
  const tab = new DeviceTabPage(page);
  await tab.openPanel();
  await expect(tab.controlledRow()).toContainText(/Connected|Připojeno/u);
  return tab;
}

test.describe("device settings editor", () => {
  test("ST-01 ST-06 ST-08 L15-SET-210 builds Kurz ALS from AED training, applies it, and the device takes it at the next power-on", async ({
    page,
    session,
  }) => {
    test.setTimeout(180_000);
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode, "aed-training");
    await device.boot();
    await session.instructor.command({ type: "startRun" });
    const tab = await openPanelWithDevice(page, session.sessionId, session.instructorToken);
    await expect(tab.controlledRow().getByText("AED", { exact: true })).toBeVisible();

    const settings = new DeviceSettingsPage(page);
    await settings.open();
    await expect(settings.heading()).toBeVisible();
    await settings.profileSelect().selectOption({ label: "AED training" });
    await expect(settings.derivedCard()).toContainText("AED");
    await settings.shortcut("Manual").click();
    await expect(settings.derivedCard().getByText("Manual", { exact: true }).first()).toBeVisible();
    await expect(settings.summary()).toContainText("1 change");
    await settings.openGroup("Manual");
    await expect(settings.field("manual.manualAccess").getByText("• changed")).toBeVisible();

    await settings.saveToProfile().click();
    await expect(settings.nameDialog()).toBeVisible();
    await settings.saveAs("Kurz ALS");
    await expect(settings.profileSelect().locator("option:checked")).toHaveText(
      "Kurz ALS (custom)",
    );
    await expect(settings.summary()).toHaveText("No changes");

    await settings.saveAndApply().click();
    await expect(settings.heading()).toBeHidden();
    // The editor closed with the frame; the panel "Monitor" shows the pending profile (MX-94).
    await tab.openPanel();
    await expect(tab.controlledRow()).toContainText(/after power-on Kurz ALS/u);

    await device.hold("ON", OFF_HOLD_MS);
    await expect(device.screenFrame("off")).toBeVisible();
    await device.advance(LONG_OFF_MS);
    await device.boot();
    await expect(tab.controlledRow().getByText("Manual", { exact: true })).toBeVisible();
    await expect(tab.controlledRow()).toContainText("Kurz ALS");
    await expect(tab.controlledRow()).not.toContainText(/after power-on/u);
    await devicePage.close();
  });

  test("FD-03 ST-05 a built-in profile of MonitorC3 opens in the settings editor against the real server", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    await joinC3(page, started);
    await openDevicesTab(page, started);

    const settings = new DeviceSettingsPage(page);
    await settings.openButton().click();
    await expect(settings.heading()).toBeVisible();
    await expect(settings.profileSelect()).toBeVisible();
    await expect(page.getByText("The profile could not be loaded.")).toHaveCount(0);
    await settings.openGroup("Defibrillation");
    await expect(settings.field("defib.chargingToneManual")).toBeVisible();
    await expect(settings.summary()).toHaveText("No changes");

    // `als-training` exists in every model: the detail request names the model, so the editor
    // gets the MonitorC3 profile and not the MonitorL15 one of the same id.
    await settings.profileSelect().selectOption({ label: "ALS training" });
    await expect(page.getByText("The profile could not be loaded.")).toHaveCount(0);
    await expect(settings.field("defib.chargingToneManual")).toBeVisible();
    await expect(settings.summary()).toHaveText("No changes");
  });

  test("ST-08 an immediate field reaches the device without a power cycle", async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(180_000);
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await device.boot();
    await startMonitoring(session.instructor);
    await device.advance(VALUES_SETTLE_MS);
    await expect(device.channelCanvases()).toHaveCount(1);
    await session.instructor.command({ type: "startRun" });
    const tab = await openPanelWithDevice(page, session.sessionId, session.instructorToken);

    const settings = new DeviceSettingsPage(page);
    await settings.open();
    await settings.openGroup("Alarms");
    await settings.field("alarms.alarmVolume").getByRole("button", { name: "Increase" }).click();
    await settings.openGroup("Monitoring");
    await settings
      .field("monitoring.channel2")
      .getByLabel("Channel 2")
      .selectOption({ label: "SpO2" });
    await expect(settings.summary()).toContainText(
      "2 changes · applies at the next power-on of the monitor (Channel 2, Volume at once)",
    );

    await settings.saveAndApply().click();
    await settings.saveAs("Okamžitě");
    await expect(settings.heading()).toBeHidden();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await device.advance(2_000);
    await expect(device.screenFrame("home")).toBeVisible();
    await expect(device.channelCanvases()).toHaveCount(2);
    // The editor closed with the frame; the panel "Monitor" shows the pending profile (MX-94).
    await tab.openPanel();
    await expect(tab.controlledRow()).toContainText(/after power-on Okamžitě/u);
    await devicePage.close();
  });

  test("the editor leaves the header and the bottom bar where they are and the bar still works", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await page.setViewportSize(COMPACT);
    const panel = new ControlPanelPage(page);
    const tab = await openPanelWithDevice(page, session.sessionId, session.instructorToken);
    const header = page.locator("header").first();
    const bar = panel.cpr().locator("xpath=..");
    const before = { header: await header.boundingBox(), bar: await bar.boundingBox() };
    expect(before.header).not.toBeNull();
    expect(before.bar).not.toBeNull();

    const settings = new DeviceSettingsPage(page);
    await settings.open();
    await expect(tab.profileCard()).toHaveCount(0);
    const during = { header: await header.boundingBox(), bar: await bar.boundingBox() };
    expect(during).toEqual(before);

    await panel.cpr().click();
    // A tick that runs before the command has reached the server publishes nothing and the flag
    // would stay off, so the server is asked first.
    await expect.poll(() => session.instructor.eventsOfType("setFlags")).toHaveLength(1);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect.poll(() => session.instructor.snapshot()?.flags.cprInProgress).toBe(true);
    await expect(settings.heading()).toBeVisible();
    const after = { header: await header.boundingBox(), bar: await bar.boundingBox() };
    expect(after).toEqual(before);
    await devicePage.close();
  });

  test("FX-02 the document never scrolls with the editor open, only the field list does", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    const panel = new ControlPanelPage(page);
    const settings = new DeviceSettingsPage(page);
    const documentFits = (): Promise<boolean> =>
      page.evaluate(() => {
        const root = document.scrollingElement;
        return root !== null && root.scrollHeight === window.innerHeight;
      });
    for (const size of [COMPACT, LARGE]) {
      await page.setViewportSize(size);
      await panel.open(session.sessionId, session.instructorToken);
      await new DeviceTabPage(page).openPanel();
      await settings.openButton().first().click();
      await settings.derivedCard().waitFor();
      for (const group of ["general", "manual", "simulation"]) {
        await settings.showGroup(group);
        expect(await documentFits()).toBe(true);
        await page.mouse.move(size.width / 2, size.height / 2);
        await page.mouse.wheel(0, 5_000);
        await page.keyboard.press("End");
        expect(await documentFits()).toBe(true);
        expect(await page.evaluate(() => document.scrollingElement?.scrollTop ?? -1)).toBe(0);
        const footer = await settings.footer().boundingBox();
        const bar = await panel.dock().boundingBox();
        expect(footer).not.toBeNull();
        expect(bar).not.toBeNull();
        if (footer !== null && bar !== null) {
          expect(footer.y + footer.height).toBeLessThanOrEqual(bar.y + 1);
        }
      }
      await settings.back().click();
      await expect(settings.heading()).toBeHidden();
    }
    await devicePage.close();
  });

  test("ST-05 MX-94 asks Discard changes before 'Back to the run' leaves unsaved settings", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await openPanelWithDevice(page, session.sessionId, session.instructorToken);
    const settings = new DeviceSettingsPage(page);
    await settings.open();
    await settings.openGroup("AED");
    await settings.field("aed.stackedShocks").getByRole("button").click();
    await settings.back().click();
    const dialog = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Keep editing" }).click();
    await expect(settings.heading()).toBeVisible();
    await expect(settings.summary()).toContainText("1 change");
    await settings.back().click();
    await dialog.getByRole("button", { name: "Discard" }).click();
    await expect(settings.heading()).toBeHidden();
    await expect(page.getByRole("region", { name: "Patient", exact: true })).toBeVisible();
    await devicePage.close();
  });

  test("ST-01 MP-12 there is no settings button until a device has joined, then it is enabled", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const tab = new DeviceTabPage(page);
    await tab.openPanel();
    const settings = new DeviceSettingsPage(page);
    await expect(page.getByText("No monitor is connected yet.")).toBeVisible();
    await expect(settings.openButton()).toHaveCount(0);
    await expect(settings.profileSelect()).toHaveCount(0);
    await expect(tab.setupProfile()).toHaveCount(0);

    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await expect(settings.openButton()).toBeEnabled();
    await expect(tab.setupProfile()).toBeEnabled();
    await devicePage.close();
  });

  test("the editor has no WCAG 2.2 AA violations full and compact, and a dialog open", async ({
    browser,
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    // The device page pauses the clock of its browser context, and axe cannot run on a page whose
    // timers are paused: the device gets its own context.
    const deviceContext = await browser.newContext({ baseURL: PREVIEW_ORIGIN });
    const devicePage = await deviceContext.newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await page.setViewportSize(COMPACT);
    await openPanelWithDevice(page, session.sessionId, session.instructorToken);
    const settings = new DeviceSettingsPage(page);
    await settings.open();
    await expectNoAxeViolations(page);
    for (const name of ["Manual", "AED", "Transmission", "Simulation", "Events"]) {
      await settings.openGroup(name);
      await expectNoAxeViolations(page);
    }
    await settings.saveToProfile().click();
    await expect(settings.nameDialog()).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(settings.nameDialog()).toBeHidden();

    await page.setViewportSize(LARGE);
    await expectNoAxeViolations(page);
    await deviceContext.close();
  });

  test("MX-76 Edit… and the cog of the panel Monitor close it and show the settings editor", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(COMPACT);
    await panel.open(session.sessionId, session.instructorToken);
    const tab = new DeviceTabPage(page);
    const settings = new DeviceSettingsPage(page);

    await tab.openPanel();
    await tab.editProfile().click();
    await expect(tab.panel()).toBeHidden();
    await expect(settings.heading()).toBeVisible();
    await expect(panel.frame()).toBeVisible();
    await expect(panel.dock()).toBeVisible();
    await settings.back().click();
    await expect(panel.frame()).toHaveCount(0);
    await expect(panel.content()).toBeVisible();

    await tab.openPanel();
    await tab
      .row(/^MonitorL15/u)
      .getByRole("button", { name: /^(Monitor settings of|Nastavení monitoru)/u })
      .click();
    await expect(tab.panel()).toBeHidden();
    await expect(settings.heading()).toBeVisible();
  });
});

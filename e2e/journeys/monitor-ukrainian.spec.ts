import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceSettingsPage } from "../pages/device-settings.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import {
  LANDSCAPE_VIEWPORT,
  MonitorG1Page,
  PORTRAIT_VIEWPORT,
  setPart,
  startMonitorG1Session,
} from "../pages/monitor-g1.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { UkrainianPage } from "../pages/ukrainian.page.js";
import {
  advanceTogether,
  joinB8,
  startSession as startB8Session,
} from "../support/monitor-b8-steps.js";
import { REALISTIC_START_MS } from "../support/monitor-b8-visual.js";
import { joinC3, startSession } from "../support/monitor-c3-journey-steps.js";
import { advanceTogether as advanceTogetherD3, joinD3 } from "../support/monitor-d3-steps.js";

import type { MonitorB8Page } from "../pages/monitor-b8.page.js";
import type { MonitorC3Page } from "../pages/monitor-c3.page.js";
import type { MonitorD3Page } from "../pages/monitor-d3.page.js";
import type { ServerControl } from "../support/server-control.js";

/** Time ON is held to turn MonitorL15 off (L15-PWR-002), and an off time that takes the pending profile (L15-PWR-005). */
const OFF_HOLD_MS = 2_000;
const LONG_OFF_MS = 30_000;

/** Time the shutdown image of MonitorC3 shows (C3-PWR-026). */
const SHUTDOWN_IMAGE_MS = 6_000;

/** MonitorD3: the start-up of 2 s and the two phases of the lamp test of 1 s (D3-PWR-010, D3-PWR-012), the switch-off delay of 10 s and the closing phase of 2.5 s (D3-PWR-020, D3-PWR-023). */
const D3_START_MS = 4_000;
const D3_OFF_MS = 12_500;

/** A text of three or more Cyrillic letters. */
const CYRILLIC = /[\u0400-\u04FF]{3,}/u;

test.describe("the monitors with a language setting in Ukrainian", () => {
  test("L15-SET-014 a MonitorL15 profile set to Ukrainian in the control panel is stored, applied at the next power-on and read back", async ({
    page,
    session,
  }) => {
    test.setTimeout(180_000);
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await device.boot();
    await session.instructor.command({ type: "startRun" });
    await page.setViewportSize({ width: 1180, height: 820 });
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    // The page clock of a device page is the clock of the whole context: the panel must be live before a device opens.
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    const tab = new DeviceTabPage(page);
    await tab.openPanel();
    await expect(tab.controlledRow()).toContainText("Connected");
    await expect(device.screen()).not.toContainText(CYRILLIC);
    const settings = new DeviceSettingsPage(page);
    await settings.applyUkrainian("General", "general.language", "Ukrainian L15");
    // The editor closed with the frame; the panel "Monitor" shows the pending profile (MX-94).
    await tab.openPanel();
    // The profile is stored and waits for the next power-on (MS07).
    await expect(tab.controlledRow()).toContainText(/after power-on Ukrainian L15/u);
    // The language waits for the next power-on (MS07, TOP15).
    await expect(device.screen()).not.toContainText(CYRILLIC);
    await device.hold("ON", OFF_HOLD_MS);
    await expect(device.screenFrame("off")).toBeVisible();
    await device.advance(LONG_OFF_MS);
    await device.boot();
    await expect(device.screen()).toContainText(CYRILLIC);
    await expect(tab.controlledRow()).toContainText("Ukrainian L15");
    await expect(tab.controlledRow()).not.toContainText(/after power-on/u);
    // Read back: the profile holds the language Ukrainian.
    await settings.openButton().click();
    await settings.profileSelect().waitFor();
    await settings.openGroup("General");
    await expect(
      settings.field("general.language").getByRole("radio", { name: "Ukrainian", exact: true }),
    ).toBeChecked();
    await devicePage.close();
  });

  test("C3-SET-010 a MonitorC3 profile set to Ukrainian in the control panel is stored, applied at the next switch-on and read back", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(180_000);
    const started = await startSession(page, serverControl);
    const { device } = await joinC3(page, started);
    await device.boot();
    await page.setViewportSize({ width: 1180, height: 820 });
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    // The page clock of a device page is the clock of the whole context: the panel must be live before a device opens.
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    const tab = new DeviceTabPage(page);
    await tab.openPanel();

    const settings = new DeviceSettingsPage(page);
    await settings.applyUkrainian("System", "system.language", "Ukrainian C3");
    // The editor closed with the frame; the panel "Monitor" shows the pending profile (MX-94).
    await tab.openPanel();
    await expect(tab.controlledRow()).toContainText(/after power-on Ukrainian C3/u);
    await switchOffAndOn(device);
    // The names of the keys of the front panel are texts of the screen language too: the jog dial now has its Ukrainian name.
    await expect(device.control("Jog dial")).toHaveCount(0);
    await device.pressDialNamed("Поворотний регулятор");
    await expect(device.mainMenu()).toContainText(CYRILLIC);
    await expect(tab.controlledRow()).toContainText("Ukrainian C3");
    await expect(tab.controlledRow()).not.toContainText(/after power-on/u);
    await settings.openButton().click();
    await settings.profileSelect().waitFor();
    await settings.openGroup("System");
    await expect(
      settings.field("system.language").getByRole("radio", { name: "Ukrainian", exact: true }),
    ).toBeChecked();
  });

  test("B8-SET-008 B8-SET-010 a MonitorB8 profile set to Ukrainian in the control panel is stored, applied at the next switch-on and read back", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(180_000);
    const started = await startB8Session(page, serverControl, true);
    await page.setViewportSize({ width: 1180, height: 820 });
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    // The page clock of a device page is the clock of the whole context: the panel must be live before a device opens.
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    // The profile `als-training` starts at once, so the monitor is on after one press.
    const device = await joinB8(page, started, "als-training");
    const tab = new DeviceTabPage(page);
    await tab.openPanel();
    await expect(tab.controlledRow()).toContainText("Connected");
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");
    await expect(device.screen()).not.toContainText(CYRILLIC);

    const settings = new DeviceSettingsPage(page);
    await settings.applyUkrainian("General", "general.language", "Ukrainian B8");
    // The editor closed with the frame; the panel "Monitor" shows the pending profile (MX-94).
    await tab.openPanel();
    // The profile is stored and waits for the next switch-on (B8-PWR-005).
    await expect(tab.controlledRow()).toContainText(/after power-on Ukrainian B8/u);
    await expect(device.screen()).not.toContainText(CYRILLIC);
    await switchOffAndOnB8(device, serverControl);
    await expect(device.screen()).toContainText(CYRILLIC);
    await expect(tab.controlledRow()).toContainText("Ukrainian B8");
    await expect(tab.controlledRow()).not.toContainText(/after power-on/u);
    // Read back: the profile holds the language Ukrainian.
    await settings.openButton().click();
    await settings.profileSelect().waitFor();
    await settings.openGroup("General");
    await expect(
      settings.field("general.language").getByRole("radio", { name: "Ukrainian", exact: true }),
    ).toBeChecked();
  });

  test("D3-SET-007 D3-SET-010 a MonitorD3 profile set to Ukrainian in the control panel is stored, applied at the next switch-on and read back", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(180_000);
    const started = await startB8Session(page, serverControl, true);
    await page.setViewportSize({ width: 1180, height: 820 });
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    // The page clock of a device page is the clock of the whole context: the panel must be live before a device opens.
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    const device = await joinD3(page, started, "als-training");
    const tab = new DeviceTabPage(page);
    await tab.openPanel();
    await expect(tab.controlledRow()).toContainText("Connected");
    await switchOnD3(device, serverControl);
    await expect(device.screen()).not.toContainText(CYRILLIC);

    const settings = new DeviceSettingsPage(page);
    await settings.applyUkrainian("General", "general.language", "Ukrainian D3");
    // The editor closed with the frame; the panel "Monitor" shows the pending profile (MX-94).
    await tab.openPanel();
    // The profile is stored and waits for the next switch-on (D3-SET-007).
    await expect(tab.controlledRow()).toContainText(/after power-on Ukrainian D3/u);
    await expect(device.screen()).not.toContainText(CYRILLIC);
    await device.turnTo("Off");
    await advanceTogetherD3(device, serverControl, D3_OFF_MS);
    await expect(device.powerState()).toHaveAttribute("data-power-state", "off");
    await switchOnD3(device, serverControl);
    await expect(device.screen()).toContainText(CYRILLIC);
    await expect(tab.controlledRow()).toContainText("Ukrainian D3");
    await expect(tab.controlledRow()).not.toContainText(/after power-on/u);
    // Read back: the profile holds the language Ukrainian.
    await settings.openButton().click();
    await settings.profileSelect().waitFor();
    await settings.openGroup("General");
    await expect(
      settings.field("general.language").getByRole("radio", { name: "Ukrainian", exact: true }),
    ).toBeChecked();
  });
});

/**
 * MonitorG1 has no language field in its setup profile, so its screen follows the language of the
 * participant's UI (OQ-2601): the visitor stores Ukrainian, the device page opens, and every text of
 * the screen is Ukrainian, in both stages, without a cut text.
 */
test.describe("MonitorG1 in Ukrainian", () => {
  for (const [name, viewport] of [
    ["landscape", LANDSCAPE_VIEWPORT],
    ["portrait", PORTRAIT_VIEWPORT],
  ] as const) {
    test(`OQ-2601 G1-SET-001 the ${name} screen of a MonitorG1 is in Ukrainian for a visitor who chose Ukrainian, with no Latin or Czech word and no cut text`, async ({
      page,
      serverControl,
    }) => {
      const ukrainian = new UkrainianPage(page);
      await ukrainian.useUkrainian();
      const session = await startMonitorG1Session(page, serverControl, false);
      for (const part of ["pads", "nibpCuff", "spo2Probe", "co2Line"] as const) {
        await setPart(session.instructor, part, true);
      }
      const device = new MonitorG1Page(page);
      await device.open(session.created.sessionCode, viewport);
      await expect(device.button("Запустити стимуляцію")).toBeVisible();
      await expect(device.button("Виміряти тиск")).toBeVisible();
      await expect(device.root()).toContainText(CYRILLIC);
      await expect(device.region("defi.title")).toHaveText("Дефібриляція");
      expect(await ukrainian.notUkrainian()).toEqual([]);
      expect(await ukrainian.cutOff()).toEqual([]);
    });
  }

  test("OQ-2601 a visitor who did not choose Ukrainian sees the English screen of a MonitorG1", async ({
    page,
    serverControl,
  }) => {
    const session = await startMonitorG1Session(page, serverControl, false);
    const device = new MonitorG1Page(page);
    await device.open(session.created.sessionCode, LANDSCAPE_VIEWPORT);
    await expect(device.button("Start pacing")).toBeVisible();
    await expect(device.root()).not.toContainText(CYRILLIC);
  });
});

/** Switches MonitorD3 on with a click on `Monitor` and runs it past the start-up and the lamp test. */
async function switchOnD3(device: MonitorD3Page, serverControl: ServerControl): Promise<void> {
  await device.turnTo("Monitor");
  await advanceTogetherD3(device, serverControl, D3_START_MS);
  await expect(device.powerState()).toHaveAttribute("data-power-state", "on");
}

/** Switches MonitorC3 off with On/Off and OK, waits for the dark screen and switches it on again. */
async function switchOffAndOn(device: MonitorC3Page): Promise<void> {
  await device.press("On/Off");
  await device.press("Softkey 4");
  await device.advance(SHUTDOWN_IMAGE_MS + 100);
  await expect(device.screen()).toHaveAttribute("data-screen", "dark");
  await device.boot();
}

/**
 * Switches MonitorB8 off with two presses of the on/standby button (B8-PWR-020, B8-PWR-022) and on again with a
 * third. The saved profile has the factory start-up, which takes 81 s of both clocks (B8-PWR-010).
 */
async function switchOffAndOnB8(
  device: MonitorB8Page,
  serverControl: ServerControl,
): Promise<void> {
  await device.pressPower();
  await device.pressPower();
  await expect(device.screen()).toHaveAttribute("data-power-state", "standby");
  await device.pressPower();
  await advanceTogether(device, serverControl, REALISTIC_START_MS);
  await expect(device.screen()).toHaveAttribute("data-power-state", "on");
}

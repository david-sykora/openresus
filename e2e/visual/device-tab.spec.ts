import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { MonitorC3Page } from "../pages/monitor-c3.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { InstructorConnection } from "../support/instructor-connection.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

test.beforeEach(() => {
  requireVisualContainer();
});

test("PV-03 PV-07 device-waiting, device-full and device-profile-card baselines", async ({
  page,
  session,
}) => {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await session.instructor.command({ type: "startRun" });
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const devices = new DeviceTabPage(page);
  await devices.openPanel();
  // No monitor has joined: the list says so and shows no placeholder slot or cards of a model (MP-12).
  await expect(page.getByText("Zatím není připojen žádný monitor.")).toBeVisible();
  await expect(devices.pendingSlot("MonitorL15")).toHaveCount(0);
  await expect(devices.addMonitor()).toBeVisible();
  await expectAppScreenshot(page, "device-waiting", APP_SCREENSHOT_SIZES.compact);

  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  await new MonitorL15Page(devicePage).open(session.sessionCode);
  await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
  const deviceInstanceId = session.instructor.deviceInstanceId();
  if (deviceInstanceId === undefined) {
    throw new Error("The joined device had no instance id");
  }
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setBattery",
      deviceInstanceId,
      well: 1,
      levelPercent: 100,
    }),
  );
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setBattery",
      deviceInstanceId,
      well: 2,
      levelPercent: 84,
    }),
  );
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setAuxPower",
      deviceInstanceId,
      on: true,
    }),
  );

  await expect(devices.row(/^MonitorL15/u)).toBeVisible();
  // Wait for the profile list so the select shows "Factory", not a raw id.
  await expect(devices.setupProfile()).toHaveValue("factory");
  await expect(page.getByRole("option", { name: "Tovární" })).toBeAttached();
  await expect(devices.battery1()).toHaveValue("100");
  await expectAppScreenshot(page, "device-full", APP_SCREENSHOT_SIZES.compact);
  // The profile card is last: its chips are read from the profile in force (PV-09).
  await expect(devices.profileCard().getByText("Realistický")).toBeVisible();
  await devices.profileCard().scrollIntoViewIfNeeded();
  await expect(devices.profileCard()).toBeInViewport({ ratio: 1 });
  await expectAppScreenshot(page, "device-profile-card", APP_SCREENSHOT_SIZES.compact);
  await devicePage.close();
});

test("MX-64 desk-ecg-dialog baseline: the dialog of the ECG leads opened by the icon of HR", async ({
  page,
  session,
}) => {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await session.instructor.command({ type: "startRun" });
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  await new MonitorL15Page(devicePage).open(session.sessionCode);
  await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
  await session.instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: "twelveLead", off: ["RA", "LL"] },
  });
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const desk = new PatientTabPage(page);
  await desk.showScreen();
  await expect(desk.sensor("ecg")).toBeChecked();
  await desk.advancedIcon("ecg").click();
  await expect(desk.ecgDialog()).toBeVisible();
  await desk.electrode("RA Odpojena").click();
  await desk.electrode("V3 Připojena").click();
  await expect(desk.electrode("V3 Odpojena")).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-ecg-dialog", APP_SCREENSHOT_SIZES.compact);
  await devicePage.close();
});

test("CC-05 CC-06 PV-04 device-full-c3 baseline with a connected MonitorC3 in manual mode", async ({
  page,
  serverControl,
}) => {
  const created = await serverControl.createSession(["monitor-l15", "monitor-c3"]);
  const instructor = await InstructorConnection.join(created, serverControl);
  try {
    const panel = new ControlPanelPage(page);
    await panel.useCzech();
    await instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorC3Page(devicePage);
    await device.open(created.sessionCode);
    await expect.poll(() => instructor.deviceInstanceId()).toBeDefined();
    const deviceInstanceId = instructor.deviceInstanceId();
    if (deviceInstanceId === undefined) {
      throw new Error("The joined device had no instance id");
    }
    await device.bootInManual();
    await instructor.command({ type: "setBattery", deviceInstanceId, well: 1, levelPercent: 100 });
    await instructor.command({ type: "setBattery", deviceInstanceId, well: 2, levelPercent: 84 });
    await instructor.command({ type: "setBattery", deviceInstanceId, well: 3, levelPercent: 50 });
    await instructor.command({ type: "setAuxPower", deviceInstanceId, on: true });

    await page.setViewportSize(APP_SCREENSHOT_SIZES.large);
    await panel.openFrozen(created.sessionId, created.instructorToken);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.setupProfile()).toHaveValue("factory");
    await expect(page.getByRole("option", { name: "Tovární" })).toBeAttached();
    await expect(devices.controlledRow().getByText("Manuální", { exact: true })).toBeVisible();
    await expect(devices.controlledRow().getByText("Auto Sync", { exact: true })).toBeVisible();
    await expect(devices.slotBattery("Modul displeje")).toHaveValue("100");
    await expect(devices.slotBattery("Pacientský modul")).toHaveValue("84");
    await expect(devices.slotBattery("Terapeutický modul")).toHaveValue("50");
    await expect(devices.mains()).toBeChecked();
    await expectAppScreenshot(page, "device-full-c3", APP_SCREENSHOT_SIZES.large);
    await devicePage.close();
  } finally {
    instructor.close();
  }
});

test("PV-04 PV-05 device-two-models baseline: a MonitorL15 and a MonitorC3 listed, the MonitorC3 controlled", async ({
  page,
  serverControl,
}) => {
  const created = await serverControl.createSession(["monitor-l15", "monitor-c3"]);
  const instructor = await InstructorConnection.join(created, serverControl);
  try {
    const panel = new ControlPanelPage(page);
    await panel.useCzech();
    await instructor.command({ type: "startRun" });
    const l15Page = await page.context().newPage();
    await pinDeviceClient(l15Page);
    await new MonitorL15Page(l15Page).open(created.sessionCode);
    await expect.poll(() => instructor.deviceInstanceId()).toBeDefined();
    const c3Page = await page.context().newPage();
    await pinDeviceClient(c3Page);
    const c3 = new MonitorC3Page(c3Page);
    await c3.open(created.sessionCode);
    await c3.bootInManual();
    await page.setViewportSize(APP_SCREENSHOT_SIZES.large);
    await panel.openFrozen(created.sessionId, created.instructorToken);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.row(/^MonitorC3/u).getByText("Manuální", { exact: true })).toBeVisible();
    await devices
      .row(/^MonitorC3/u)
      .getByRole("button", { name: /^Ovládat/u })
      .click();
    await expect(devices.controlledRow()).toContainText("MonitorC3");
    await expect(devices.profileCard().getByText("Realistický")).toBeVisible();
    await expectAppScreenshot(page, "device-two-models", APP_SCREENSHOT_SIZES.large);
    await l15Page.close();
    await c3Page.close();
  } finally {
    instructor.close();
  }
});

test("PV-06 PV-07 device-pending and device-sheet baselines: a pending MonitorC3 slot and the add-monitor sheet at its connection", async ({
  page,
  session,
}) => {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await session.instructor.command({ type: "startRun" });
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  await new MonitorL15Page(devicePage).open(session.sessionCode);
  await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const devices = new DeviceTabPage(page);
  await devices.openPanel();
  await expect(devices.row(/^MonitorL15/u)).toBeVisible();
  await devices.addMonitor().click();
  await devices.modelCard("MonitorC3").click();
  await expect(devices.modelCard("MonitorC3")).toHaveAttribute("aria-checked", "true");
  const sheetProfile = devices.sheet().getByRole("combobox", { name: "Profil nastavení" });
  await expect(sheetProfile.getByRole("option", { name: "Tovární" })).toBeAttached();
  await expect(sheetProfile).toHaveValue("factory");
  await expectAppScreenshot(page, "device-sheet", APP_SCREENSHOT_SIZES.compact);
  await expectAppScreenshot(page, "device-sheet", APP_SCREENSHOT_SIZES.large);
  await devices
    .sheet()
    .getByRole("button", { name: /^Hotovo$/u })
    .click();
  await expect(devices.sheet()).toBeHidden();
  await expect(devices.pendingSlot("MonitorC3")).toBeVisible();
  await expectAppScreenshot(page, "device-pending", APP_SCREENSHOT_SIZES.compact);
  await devicePage.close();
});

test("MX-74 MX-75 monitor-panel and monitor-add-dialog baselines: the panel Monitor with two monitors and a pending slot at 1180 and 390, and the add-monitor dialog over it", async ({
  page,
  serverControl,
}) => {
  const created = await serverControl.createSession(["monitor-l15", "monitor-c3"]);
  const instructor = await InstructorConnection.join(created, serverControl);
  try {
    const panel = new ControlPanelPage(page);
    await panel.useCzech();
    await instructor.command({ type: "startRun" });
    const l15Page = await page.context().newPage();
    await pinDeviceClient(l15Page);
    await new MonitorL15Page(l15Page).open(created.sessionCode);
    await expect.poll(() => instructor.deviceInstanceId()).toBeDefined();
    const c3Page = await page.context().newPage();
    await pinDeviceClient(c3Page);
    await new MonitorC3Page(c3Page).open(created.sessionCode);
    await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
    await panel.openFrozen(created.sessionId, created.instructorToken);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.row(/^MonitorC3/u)).toBeVisible();
    await expect(devices.setupProfile()).toHaveValue("factory");
    await expect(page.getByRole("option", { name: "Tovární" })).toBeAttached();
    // A pending slot of a third monitor, so the panel shows every kind of row.
    await devices.addMonitor().click();
    await devices.modelCard("MonitorB8").click();
    await expect(devices.modelCard("MonitorB8")).toHaveAttribute("aria-checked", "true");
    const dialogProfile = devices.sheet().getByRole("combobox", { name: "Profil nastavení" });
    await expect(dialogProfile).toHaveValue("factory");
    await page.mouse.move(40, 800);
    await expectAppScreenshot(page, "monitor-add-dialog", APP_SCREENSHOT_SIZES.compact);
    await devices
      .sheet()
      .getByRole("button", { name: /^Hotovo$/u })
      .click();
    await expect(devices.sheet()).toBeHidden();
    await expect(devices.pendingSlot("MonitorB8")).toBeVisible();
    await page.mouse.move(40, 800);
    await expectAppScreenshot(page, "monitor-panel", APP_SCREENSHOT_SIZES.compact);

    await page.keyboard.press("Escape");
    await expect(devices.panel()).toBeHidden();
    await page.setViewportSize({ width: 820, height: 1180 });
    await devices.openPanel();
    await expect(devices.pendingSlot("MonitorB8")).toBeVisible();
    await page.mouse.move(100, 1100);
    await expectAppScreenshot(page, "monitor-panel-tablet", { width: 820, height: 1180 });
    await page.keyboard.press("Escape");
    await expect(devices.panel()).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await devices.openPanel();
    await expect(devices.pendingSlot("MonitorB8")).toBeVisible();
    await page.mouse.move(200, 400);
    await expectAppScreenshot(page, "monitor-panel-phone", { width: 390, height: 844 });
    await devices.addMonitor().click();
    await expect(devices.sheet()).toBeVisible();
    await page.mouse.move(200, 10);
    await expectAppScreenshot(page, "monitor-add-dialog-phone", { width: 390, height: 844 });
    await l15Page.close();
    await c3Page.close();
  } finally {
    instructor.close();
  }
});

test("MX-74 MX-78 monitor-panel-empty baseline: the panel Monitor without a device says so and offers only '+ Add a monitor'", async ({
  page,
  session,
}) => {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await session.instructor.command({ type: "startRun" });
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const devices = new DeviceTabPage(page);
  await devices.openPanel();
  await expect(page.getByText("Zatím není připojen žádný monitor.")).toBeVisible();
  await page.mouse.move(40, 800);
  await expectAppScreenshot(page, "monitor-panel-empty", APP_SCREENSHOT_SIZES.compact);
});

test("PV-10 device-units-dialog baseline: the Units dialog with °F and kPa chosen", async ({
  page,
  session,
}) => {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await session.instructor.command({ type: "startRun" });
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await page.getByRole("button", { name: "Více" }).click();
  await page.getByRole("menuitem", { name: "Jednotky" }).click();
  const dialog = page.getByRole("dialog", { name: "Jednotky" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("radio", { name: "°F" }).click();
  await dialog.getByRole("radio", { name: "kPa" }).last().click();
  await expect(dialog.getByRole("radio", { name: "°F" })).toHaveAttribute("aria-checked", "true");
  await expectAppScreenshot(page, "device-units-dialog", APP_SCREENSHOT_SIZES.compact);
});

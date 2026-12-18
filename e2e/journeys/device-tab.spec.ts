import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { PREVIEW_ORIGIN } from "../support/e2e-addresses.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { VALUES_SETTLE_MS, startMonitoring } from "../support/monitoring-setup.js";

import type { Locator } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const LARGE = { width: 1920, height: 1080 } as const;

/** A box in CSS px. */
interface PageBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The box of a visible locator on the page. */
async function boxOf(locator: Locator): Promise<PageBox> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box ?? { x: 0, y: 0, width: 0, height: 0 };
}

/** The empty state of the panel "Monitor" while no monitor has joined (MP-12), in English. */
const NO_MONITOR_TEXT = "No monitor is connected yet.";

test.describe("panel Monitor", () => {
  test("DV-01 PV-06 PV-07 MP-12 the empty state, the add-monitor sheet with the QR and no settings button", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(page.getByRole("button", { name: "+ Add device" })).toHaveCount(0);
    // No monitor has joined: the list says so and shows no placeholder slot of a model (MP-12).
    await expect(page.getByText(NO_MONITOR_TEXT)).toBeVisible();
    await expect(devices.pendingSlot("MonitorL15")).toHaveCount(0);
    await devices.addMonitor().click();
    await expect(devices.sheet()).toBeVisible();
    await expect(devices.sheet().getByRole("img", { name: /Scan|Naskenujte/u })).toBeVisible();
    await expect(devices.openHere()).toHaveAttribute("href", /\/d\/[A-Z0-9]{6}\/monitor-l15$/u);
    await devices
      .sheet()
      .getByRole("button", { name: /^(Done|Hotovo)$/u })
      .click();
    await expect(devices.sheet()).toBeHidden();
    await expect(devices.editProfile()).toHaveCount(0);
  });

  test("DV-02 shows not connected when the device leaves", async ({ page, session }) => {
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await session.instructor.command({ type: "startRun" });

    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.row(/^MonitorL15/u)).toContainText(/Connected|Připojeno/u);

    await devicePage.close();
    await expect(devices.row(/^MonitorL15/u)).toContainText(/Disconnected|Odpojeno/u);
  });

  test("MP-12 MX-64 the panel Monitor has no WCAG 2.2 AA violations in its empty state and with a monitor, and the desk and the ECG dialog have none, full and compact", async ({
    browser,
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(COMPACT);
    await panel.open(session.sessionId, session.instructorToken);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(page.getByText(NO_MONITOR_TEXT)).toBeVisible();
    await expectNoAxeViolations(page);

    // The device page pauses the clock of its browser context, and axe cannot run on a page whose
    // timers are paused: the device gets its own context.
    const deviceContext = await browser.newContext({ baseURL: PREVIEW_ORIGIN });
    const devicePage = await deviceContext.newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await expect(devices.row(/^MonitorL15/u)).toBeVisible();
    await expectNoAxeViolations(page);

    await page.setViewportSize(LARGE);
    await expectNoAxeViolations(page);

    const desk = new PatientTabPage(page);
    await desk.showScreen();
    await expectNoAxeViolations(page);
    await desk.advancedIcon("ecg").click();
    await expect(desk.ecgDialog()).toBeVisible();
    await expectNoAxeViolations(page);
    await page.setViewportSize(COMPACT);
    await expectNoAxeViolations(page);
    await deviceContext.close();
  });

  test("MX-64 the ECG dialog from the icon of HR shows the cable on now with the off electrodes, and 'Apply' waits for a change", async ({
    page,
    session,
  }) => {
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await session.instructor.command({ type: "startRun" });
    await session.instructor.command({
      type: "setAttachment",
      attachment: "ecgLeads",
      value: { set: "twelveLead", off: ["RA", "LL"] },
    });
    const panel = new ControlPanelPage(page);
    await page.setViewportSize(COMPACT);
    await panel.open(session.sessionId, session.instructorToken);
    const desk = new PatientTabPage(page);
    await desk.showScreen();
    await expect(desk.sensor("ecg")).toBeChecked();
    await desk.advancedIcon("ecg").click();
    await expect(desk.ecgCable(/^(12 leads|12 svodů)/u)).toHaveAttribute("aria-checked", "true");
    await expect(desk.electrode(/^RA (off|odpojena)$/iu)).toHaveAttribute("aria-pressed", "false");
    await expect(desk.electrode(/^LL (off|odpojena)$/iu)).toHaveAttribute("aria-pressed", "false");
    await expect(desk.electrode(/^LA (on|připojena)$/iu)).toHaveAttribute("aria-pressed", "true");
    await expect(desk.ecgApply()).toBeDisabled();
    await desk.electrode(/^RA /u).click();
    await expect(desk.ecgApply()).toBeEnabled();
    await desk.ecgCancel().click();
    await expect(desk.ecgDialog()).toBeHidden();
    expect(session.instructor.eventsOfType("setAttachment")).toHaveLength(1);
    await devicePage.close();
  });

  test("EL-04 EL-09 ECG leads choice survives snapshots, applies 3-lead with RA off and the device shows it", async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    await session.instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await device.boot();
    await startMonitoring(session.instructor);
    await device.advance(VALUES_SETTLE_MS);
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const desk = new PatientTabPage(page);
    await desk.showScreen();
    await desk.advancedIcon("ecg").click();
    await expect(desk.ecgDialog()).toBeVisible();
    await desk.ecgCable(/3 leads|3 svody/u).click();
    await desk.electrode(/^RA /u).click();
    await expect(desk.electrode(/^RA (off|odpojena)$/iu)).toHaveAttribute("aria-pressed", "false");
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(desk.electrode(/^RA (off|odpojena)$/iu)).toBeVisible();
    await desk.ecgApply().click();
    await expect(desk.ecgDialog()).toBeHidden();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect
      .poll(() => session.instructor.snapshot()?.attachments.ecgLeads)
      .toEqual({ set: "limb3", off: ["RA"] });
    await desk.advancedIcon("ecg").click();
    await expect(desk.ecgCable(/^(3 leads|3 svody)/u)).toHaveAttribute("aria-checked", "true");
    await expect(desk.electrode(/^RA (off|odpojena)$/iu)).toHaveAttribute("aria-pressed", "false");
    await desk.ecgCancel().click();
    await device.advance(2_000);
    await expect(device.messageArea()).toContainText("RA Leads Off");
    await devicePage.close();
  });

  test("MP-12 a joined monitor, probes on, force shock, three channels then factory leaves one", async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    await session.instructor.command(
      InstructorCommandSchema.parse({
        type: "setDefaultSetupProfile",
        deviceId: "monitor-l15",
        profileId: "als-training",
      }),
    );
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(page.getByText(NO_MONITOR_TEXT)).toBeVisible();
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode, "als-training");
    await expect(devices.row(/^MonitorL15/u)).toBeVisible();
    const desk = new PatientTabPage(page);
    await desk.showScreen();
    await desk.sensor("spo2").click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await desk.sensor("capnography").click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await devices.openPanel();
    await session.instructor.command({ type: "setNextAnalysisOverride", decision: "shock" });
    await device.boot();
    await startMonitoring(session.instructor);
    await device.advance(VALUES_SETTLE_MS);
    await expect(device.channelCanvases()).toHaveCount(3);
    await devices.setupProfile().selectOption("factory");
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await device.advance(2_000);
    await expect(device.channelCanvases()).toHaveCount(1);
    await devicePage.close();
  });

  test("the panel Monitor has no next-analysis section and the command still works", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await panel.open(session.sessionId, session.instructorToken);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    await new MonitorL15Page(devicePage).open(session.sessionCode);
    await expect(devices.row(/^MonitorL15/u)).toBeVisible();
    await expect(page.getByText(/Next analysis|DALŠÍ ANALÝZA/iu)).toHaveCount(0);
    await expect(page.getByRole("radio", { name: /By rhythm|Podle rytmu/u })).toHaveCount(0);

    await session.instructor.command({ type: "setNextAnalysisOverride", decision: "noShock" });

    expect(session.instructor.eventsOfType("setNextAnalysisOverride")).toHaveLength(1);
  });

  test("MX-74 MX-72 the panel Monitor opens from the right at 620 px at 1180 x 820, with the monitors, the power and the profile of the controlled one, and covers the window on a phone", async ({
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
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    const box = await boxOf(devices.panel());
    expect(box.width).toBeCloseTo(620, 0);
    expect(box.height).toBeCloseTo(COMPACT.height, 0);
    expect(box.x + box.width).toBeCloseTo(COMPACT.width, 0);
    await expect(devices.row(/^MonitorL15/u)).toBeVisible();
    await expect(devices.controlledRow()).toContainText("MonitorL15");
    await expect(devices.addMonitor()).toBeVisible();
    await expect(page.getByRole("region", { name: /^(Power|Napájení)$/u })).toContainText(
      "MonitorL15",
    );
    await expect(devices.profileCard()).toContainText("MonitorL15");
    await expect(devices.battery1()).toBeVisible();
    await expect(devices.mains()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(devices.panel()).toBeHidden();
  });

  test("MX-74 the panel Monitor stands at the right edge with 620 px at 820 px and covers the window below 700 px", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const panel = new ControlPanelPage(page);
    await page.setViewportSize({ width: 820, height: 1180 });
    await panel.open(session.sessionId, session.instructorToken);
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    const tablet = await boxOf(devices.panel());
    expect(tablet.width).toBeCloseTo(620, 0);
    expect(tablet.x + tablet.width).toBeCloseTo(820, 0);
    expect(tablet.height).toBeCloseTo(1180, 0);
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 699, height: 844 });
    await devices.openPanel();
    const phone = await boxOf(devices.panel());
    expect(phone.width).toBeCloseTo(699, 0);
    expect(phone.height).toBeCloseTo(844, 0);
  });

  test("MX-77 MX-90 the panel is the only place of the list, the power and the profile, and the chip, not a navigation entry, keeps the attention", async ({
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
    const devices = new DeviceTabPage(page);
    await expect(devices.list()).toHaveCount(0);
    await devices.openPanel();
    await expect(devices.list()).toHaveCount(1);
    expect({
      row: await devices.row(/^MonitorL15/u).count(),
      power: await page.getByRole("region", { name: /^(Power|Napájení)$/u }).count(),
      profile: await devices.profileCard().count(),
    }).toEqual({ row: 1, power: 1, profile: 1 });
    await page.keyboard.press("Escape");
    await expect(devices.panel()).toBeHidden();
    await expect(devices.list()).toHaveCount(0);
    await expect(panel.monitorChip()).not.toHaveAttribute("data-attention", "");
    await devicePage.close();
    await expect(panel.monitorChip()).toHaveAttribute("data-attention", "");
  });
});

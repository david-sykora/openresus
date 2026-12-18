import { expect, test } from "../fixtures/test.js";
import { NibpGroupPage } from "../pages/nibp-group.page.js";
import {
  joinC3,
  openDesk,
  openDevicesTab,
  startSession,
} from "../support/monitor-c3-journey-steps.js";
import { PACING_CURRENT_MA, startPacer, startPacingScene } from "../support/monitor-c3-steps.js";

/** The empty state of the panel "Monitor" while no monitor has joined (MP-12), in English or Czech. */
const NO_MONITOR_TEXT = /^(No monitor is connected yet\.|Zatím není připojen žádný monitor\.)$/u;

/** The height of the document and of the window, to see that the page does not scroll. */
interface DocumentHeights {
  readonly document: number;
  readonly viewport: number;
}

test.describe("the control panel with MonitorC3", () => {
  test("MP-12 PV-06 PV-07 the panel Monitor adds a MonitorC3 from the sheet, waits for it and shows the joined MonitorC3", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    const devices = await openDevicesTab(page, started);
    // The session has no device yet: the list says so and shows no placeholder of a model (MP-12).
    await expect(page.getByText(NO_MONITOR_TEXT)).toBeVisible();
    await expect(devices.pendingSlot("MonitorL15")).toHaveCount(0);
    await expect(devices.addMonitor()).toHaveClass(/secondary/u);

    await devices.addMonitor().click();
    await expect(devices.modelCard("MonitorL15")).toHaveAttribute("aria-checked", "true");
    await expect(devices.openHere()).toHaveAttribute("href", /\/d\/[A-Z0-9]{6}\/monitor-l15$/u);
    await devices.modelCard("MonitorC3").click();
    await expect(devices.modelCard("MonitorC3")).toHaveAttribute("aria-checked", "true");
    await expect(devices.openHere()).toHaveAttribute("href", /\/d\/[A-Z0-9]{6}\/monitor-c3$/u);
    await devices
      .sheet()
      .getByRole("button", { name: /^(Done|Hotovo)$/u })
      .click();
    await expect(devices.pendingSlot("MonitorC3")).toBeVisible();
    await expect(devices.pendingSlot("MonitorL15")).toHaveCount(0);

    await joinC3(page, started);
    await expect(devices.pendingSlot("MonitorC3")).toHaveCount(0);
    await expect(devices.row(/^MonitorC3/u)).toBeVisible();
    await expect(devices.controlledRow()).toContainText("MonitorC3");
  });

  test("CC-05 the power section has three battery selects and the mains, and 1180 x 820 does not scroll", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    await joinC3(page, started);
    const deviceInstanceId = started.instructor.deviceInstanceId();
    if (deviceInstanceId === undefined) {
      throw new Error("The joined device had no instance id");
    }
    await started.instructor.command({
      type: "setBattery",
      deviceInstanceId,
      well: 1,
      levelPercent: 100,
    });
    await started.instructor.command({
      type: "setBattery",
      deviceInstanceId,
      well: 2,
      levelPercent: 84,
    });
    await started.instructor.command({
      type: "setBattery",
      deviceInstanceId,
      well: 3,
      levelPercent: "absent",
    });
    await started.instructor.command({ type: "setAuxPower", deviceInstanceId, on: true });

    const devices = await openDevicesTab(page, started);
    await expect(devices.slotBattery("Display module")).toHaveValue("100");
    await expect(devices.slotBattery("Patient module")).toHaveValue("84");
    await expect(devices.slotBattery("Therapy module")).toHaveValue("absent");
    await expect(devices.mains()).toBeChecked();
    await expect(devices.slotBattery("Battery 1")).toHaveCount(0);
    await expect(devices.list()).toBeInViewport();
    const heights = await page.evaluate((): DocumentHeights => ({
      document: document.documentElement.scrollHeight,
      viewport: window.innerHeight,
    }));
    expect(heights.document).toBeLessThanOrEqual(heights.viewport);

    await devices.slotBattery("Therapy module").selectOption("20");
    await expect
      .poll(() => started.instructor.eventsOfType("setBattery").at(-1)?.payload.well)
      .toBe(3);
  });

  test("CC-06 CC-07 a pacing MonitorC3 shows its mode in its row, and the stopped pause in the row and the header", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    const opened = await joinC3(page, started);
    await startPacingScene(opened);
    await startPacer(opened, serverControl, PACING_CURRENT_MA);

    const devices = await openDevicesTab(page, started);
    await expect(devices.controlledRow().getByText("Pacing", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(devices.controlledRow().getByText("DEMAND 70/50")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Pacing · (captured|no capture), 70\/min · 50 mA$/u }),
    ).toBeVisible();

    await opened.device.press("Softkey 6");
    await expect(opened.device.instructionLine().getByText("Pause pacing?")).toBeVisible();
    await opened.device.press("Softkey 3");
    await expect(devices.controlledRow().getByText("DEMAND 70/50 · stopped")).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      page.getByRole("button", { name: /^Pacing stopped, 70\/min · 50 mA$/u }),
    ).toBeVisible();
  });

  test("CC-06 a MonitorC3 in the manual mode shows Manual and Auto Sync in its row", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    const opened = await joinC3(page, started);
    await opened.device.bootInManual();

    const devices = await openDevicesTab(page, started);
    await expect(devices.controlledRow().getByText("Manual", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await expect(devices.controlledRow().getByText("Auto Sync", { exact: true })).toBeVisible();
  });

  test("CC-08 the NIBP group shows the interval the MonitorC3 reports", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    const opened = await joinC3(page, started);
    await opened.device.boot();
    await opened.device.press("Softkey 6");
    await expect(opened.device.nibpInterface()).toBeVisible();
    await opened.device.press("Softkey 4");

    await openDesk(page, started);
    const nibp = new NibpGroupPage(page);
    await nibp.open();
    await expect(nibp.group().getByText("Interval 5 min")).toBeVisible({ timeout: 20_000 });
  });

  test("CC-09 the ECG dialog explains the electrodes with the leads of MonitorC3", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    await joinC3(page, started);
    await started.instructor.command({
      type: "setAttachment",
      attachment: "ecgLeads",
      value: { set: "limb3", off: [] },
    });

    const desk = await openDesk(page, started);
    await desk.advancedIcon("ecg").click();
    await desk.electrode(/^RA/u).focus();
    await expect(
      page.getByRole("dialog").getByText(/I, II, aVR, aVL, aVF and -aVR/u),
    ).toBeVisible();
  });
});

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { attachFromDevicesTab } from "../support/monitor-b8-journey-steps.js";
import { advanceTogether, joinB8, startSession } from "../support/monitor-b8-steps.js";
import { armNibpFailure, jumpTogether, openMonitoredScreen } from "../support/monitor-b8-visual.js";

/** Viewport of the control panel in the journeys: the compact layout. */
const PANEL_VIEWPORT = { width: 1180, height: 820 } as const;

/**
 * The time of the values after the attachments: 24 s are crossed by a jump of both clocks and 8 s run,
 * so that the detectors see the beats before the values are read. The CO2 module calibrates for 20 s
 * (B8-CO2-001) and the first breath ends after it, SpO2 shows 8 s after the probe (B8-SPO-003).
 */
const VALUES_JUMP_MS = 24_000;
const VALUES_RUN_MS = 8_000;

/**
 * The time from the start of a manual measurement at 120 per minute to its end: the result comes at
 * 13.4 s and the cuff is empty at 14.7 s (B8-NBP-023, B8-NBP-026 with steps of 1.0 s); 15.1 s is after
 * both.
 */
const NIBP_ENDED_MS = 15_125;

/** The time after the switch-on at which a NIBP journey starts its measurement: the values of the patient are not needed. */
const NIBP_AFTER_ON_MS = 1_000;

/** The result of the patient of the NIBP baselines, 126/81 mmHg with the mean 96 (B8-NBP-026). */
const NIBP_RESULT = { systolic: 126, diastolic: 81, mean: 96 } as const;

/** The middle of the NIBP window of the screen in logical px (B8-SCR-044). */
const NIBP_WINDOW = { x: 1119, y: 851 } as const;

test.describe("MonitorB8 monitoring journeys", () => {
  test("B8-ECG-011 B8-SPO-001 B8-SPO-006 B8-CO2-002 B8-CO2-005 B8-TMP-001 B8-SCR-004 sensors attached from the panel Monitor show HR, SpO2 with PR, EtCO2 with RR and T1 with their four waveforms", async ({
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
    const device = await joinB8(page, started, "als-training");
    await new PatientTabPage(page).showScreen();
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");
    await expect(device.window("hr").getByTestId("window-value")).toHaveText("---");

    await attachFromDevicesTab(page, device, serverControl);
    await jumpTogether(device, serverControl, VALUES_JUMP_MS);
    await advanceTogether(device, serverControl, VALUES_RUN_MS);
    await expect(device.window("hr").getByTestId("window-value")).toHaveText(/^\d+$/u);
    await expect(device.window("hr").getByTestId("window-source")).toHaveText("ECG");
    await expect(device.window("spo2").getByTestId("window-value")).toHaveText(/^\d+$/u);
    await expect(device.window("spo2").getByTestId("window-pulse-rate")).toHaveText(
      /^PR \d+ \/min$/u,
    );
    await expect(device.window("co2").getByTestId("window-rr")).toHaveText(/^RR \d+ \/min$/u);
    await expect(device.window("co2").getByTestId("window-value")).toHaveText(/^\d+$/u);
    await expect(device.window("temp").getByTestId("window-value")).toHaveText(/^\d+\.\d$/u);
    await expect(device.sweepCanvases()).toHaveCount(4);
    for (const field of [0, 1, 2, 3]) {
      expect(await device.sweepInk(field), `field ${String(field)}`).toBeGreaterThan(0);
    }
  });

  test("B8-NBP-020 B8-NBP-026 B8-NBP-028 B8-NBP-010 a manual NIBP from the NIBP Start key ends with the result in the window and nibpMeasured in the run record", async ({
    page,
    serverControl,
  }) => {
    const setup = await openMonitoredScreen(page, serverControl, NIBP_AFTER_ON_MS, { nibp: true });
    const { device, instructor } = setup;
    await expect(device.window("nibp").getByTestId("window-nibp-primary")).toHaveText("---/---");
    await device.touchElement(device.menuKey("nibpStart"));
    await expect(device.menuKey("nibpStart")).toContainText("Cancel");
    await advanceTogether(device, serverControl, NIBP_ENDED_MS);
    await expect(device.window("nibp").getByTestId("window-nibp-primary")).toHaveText("126/ 81");
    await expect(device.window("nibp").getByTestId("window-nibp-secondary")).toHaveText("(96)");
    await expect(device.menuKey("nibpStart")).not.toContainText("Cancel");
    await expect.poll(() => instructor.eventsOfType("nibpMeasured")).toHaveLength(1);
    expect(instructor.eventsOfType("nibpMeasured")[0]?.payload).toMatchObject(NIBP_RESULT);
  });

  test("B8-NBP-060 B8-NBP-061 B8-NBP-062 B8-ALM-073 B8-ALM-203 an instructor NIBP failure shows its window text and the alarm text of its kind and reports nibpFailed", async ({
    page,
    serverControl,
  }) => {
    const setup = await openMonitoredScreen(page, serverControl, NIBP_AFTER_ON_MS, { nibp: true });
    const { device, instructor } = setup;
    await armNibpFailure(setup, "timeOut");
    await device.touchElement(device.menuKey("nibpStart"));
    await advanceTogether(device, serverControl, NIBP_ENDED_MS);
    await expect(device.window("nibp").getByTestId("window-message")).toHaveText("Long meas. time");
    await expect(device.window("nibp").getByTestId("window-nibp-primary")).toHaveText("---/---");
    expect(await device.messageIds()).toEqual(["checkNibp"]);
    await expect(device.messageBoxes().first()).toHaveAttribute("data-kind", "low");
    await expect.poll(() => instructor.eventsOfType("nibpFailed")).toHaveLength(1);
    expect(instructor.eventsOfType("nibpFailed")[0]?.payload.kind).toBe("timeOut");
    expect(instructor.eventsOfType("nibpMeasured")).toHaveLength(0);
  });

  test("B8-NBP-040 B8-NBP-041 B8-NBP-050 B8-NBP-052 B8-NBP-012 cycling starts from NIBP Auto Start with its first result, and STAT starts and stops from the NIBP menu", async ({
    page,
    serverControl,
  }) => {
    const setup = await openMonitoredScreen(page, serverControl, NIBP_AFTER_ON_MS, { nibp: true });
    const { device, instructor } = setup;
    await device.touchElement(device.menuKey("nibpAuto"));
    await expect(device.menuKey("nibpAuto")).toContainText("Stop");
    await advanceTogether(device, serverControl, NIBP_ENDED_MS);
    await expect(device.window("nibp").getByTestId("window-nibp-primary")).toHaveText("126/ 81");
    await expect(device.window("nibp").getByTestId("nibp-bar")).toHaveCount(1);
    await expect.poll(() => instructor.eventsOfType("nibpMeasured")).toHaveLength(1);

    await device.touchScreenAt(NIBP_WINDOW);
    await expect(device.panel()).toHaveAttribute("data-menu", "nibp");
    await expect(device.panelControl("nibpStat")).toContainText("Start STAT");
    await device.touchElement(device.panelControl("nibpStat"));
    await expect(device.panelControl("nibpStat")).toContainText("Stop STAT");
    await expect(device.window("nibp").getByTestId("nibp-stat")).toHaveText("STAT");
    await device.touchElement(device.panelControl("nibpStat"));
    await expect(device.panelControl("nibpStat")).toContainText("Start STAT");
    await expect(device.window("nibp").getByTestId("nibp-stat")).toHaveCount(0);
  });
});

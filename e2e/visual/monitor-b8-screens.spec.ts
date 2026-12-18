import { expect, test } from "../fixtures/test.js";
import { advanceTogether } from "../support/monitor-b8-steps.js";
import {
  PATIENT_CHANGE_MS,
  VALUES_SHOWN_AFTER_ON_MS,
  armNibpFailure,
  openMainScreen,
  openMonitoredScreen,
  takeOff,
} from "../support/monitor-b8-visual.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-b8";

/**
 * Time after a menu opens at which it is captured: 1.0 s. The sweeps restart at the left edge of the
 * narrower waveform area when the panel opens (B8-SCR-033); with the page clock paused no frame has
 * drawn them yet, so the capture waits for 1.0 s, which keeps the colon of the time in its phase.
 */
const PANEL_SETTLE_MS = 1000;

/** The middle of the HR and SpO2 windows of the screen in logical px (B8-SCR-044). */
const HR_WINDOW = { x: 1119, y: 214 } as const;
const SPO2_WINDOW = { x: 1119, y: 426 } as const;

/** The middle of the NIBP window of the screen in logical px (B8-SCR-044). */
const NIBP_WINDOW = { x: 1119, y: 851 } as const;

/**
 * The time after the normal screen appears at which the NIBP baselines start their measurement:
 * 9.75 s, so that HR and SpO2 show values and the session clock stands at :00.25 of a second
 * (0.5 s at the switch-on press).
 */
const NIBP_AFTER_ON_MS = 9_750;

/**
 * The times after the touch on a NIBP key at which the NIBP baselines are captured. The session clock
 * is at :00.25 of a second at the touch, so each of these puts it at :00.375: 125 ms from the edge of
 * the colon (B8-SCR-024) and 125 ms from the redraws of the cuff pressure, which come every 250 ms
 * (B8-NBP-006). With HR 120 a step is held for 1.0 s: the pump starts at 1.0 s, 135 mmHg is reached at
 * 6.4 s, the steps are 125 to 65 mmHg, the result comes at 13.4 s and the cuff is empty at 14.7 s.
 */
const NIBP_STEPS_MS = 9_125;
const NIBP_EMPTY_CUFF_MS = 15_125;

/** The list Cycle Time opens with 15 min, its current value, in its first row: seven scrolls up bring `1 min` to it (B8-SCR-086, B8-NBP-071). */
const LIST_ROWS_ABOVE_FIRST = 7;

/** The middle of the patient box of the screen in logical px (B8-SCR-021). */
const PATIENT_BOX = { x: 1046, y: 55 } as const;

/**
 * Time after the touch on the patient box at which the notice is captured: 1.0 s, which keeps the
 * colon of the time in the same half second and leaves 2.0 s before the notice ends (B8-OPT-003).
 */
const NOTICE_CAPTURE_MS = 1000;

test.beforeEach(() => {
  requireVisualContainer();
});

test("B8-PWR-017 B8-SCR-006 B8-SCR-011 B8-SCR-012 B8-SCR-095 monitor-b8-main baseline: the factory profile 3.75 s after the start-up, the alarm area empty, the profile name and the time with its colon shown, four flat lines sweeping with their labels, five windows with limits and dashes", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMainScreen(page, serverControl, "factory");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "main", PREFIX);
});

test("B8-SCR-026 B8-OPT-001 B8-SCR-032 monitor-b8-main-notice baseline: the patient box touched, the Not Implemented notice in box 1 and the yellow focus outline on the patient box while the flat lines keep sweeping", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMainScreen(page, serverControl, "factory");
  await device.touchScreenAt(PATIENT_BOX);
  await device.advance(NOTICE_CAPTURE_MS);
  await expect(device.messageBoxes()).toHaveCount(1);
  await expect(device.patientBox()).toHaveAttribute("data-focused", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await device.unlockAudio();
  await expectScreenshot(page, "main-notice", PREFIX);
});

test("B8-SCR-039 B8-SCR-118 B8-SET-011 monitor-b8-main-alarm-training baseline: the alarm-training profile, its limits 60 and 100, 94 and OFF, 36.0 and 38.0, SYS 100 and 160 and its name on line 4 of the patient box", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMainScreen(page, serverControl, "alarm-training");
  await expect(device.patientLine(4)).toHaveText("Alarm Training");
  await expect(device.window("spo2").getByTestId("limit-high")).toHaveText("OFF");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "main-alarm-training", PREFIX);
});

test("B8-ECG-011 B8-ECG-020 B8-ECG-027 B8-SPO-001 B8-SPO-006 B8-CO2-002 B8-CO2-005 B8-TMP-001 monitor-b8-monitoring-all-sensors baseline: sinus rhythm with every sensor, ECG II with Monit. filter and V1 with their 1 mV bars, HR with ECG and the symbol of the beat source, SpO2 with three asterisks, PR and the pleth, EtCO2 with Fi and RR and Apnea deactivated (the CO2 alarms are not armed yet), the capnogram with its scale, the temperature, the labels in waveLabel", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitoredScreen(page, serverControl, VALUES_SHOWN_AFTER_ON_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expect(device.window("hr").getByTestId("window-source")).toHaveText("ECG");
  await expect(device.window("spo2").getByTestId("signal-star")).toHaveCount(3);
  await expect(device.window("co2").getByTestId("window-rr")).toHaveText(/^RR \d+ \/min$/u);
  await expect(device.window("co2").getByTestId("window-message")).toHaveText("Apnea deactivated");
  await expectScreenshot(page, "monitoring-all-sensors", PREFIX);
});

test("B8-ECG-041 B8-ECG-042 B8-ECG-005 monitor-b8-monitoring-leads-off baseline: the electrode RA taken off, RA lead off on the ECG 1 row, which shows the fallback lead III, the HR going on", async ({
  page,
  serverControl,
}) => {
  const setup = await openMonitoredScreen(page, serverControl, VALUES_SHOWN_AFTER_ON_MS);
  await setup.instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: "limb5", off: ["RA"] },
  });
  await advanceTogether(setup.device, serverControl, PATIENT_CHANGE_MS);
  await expect(setup.device.timeText()).toHaveAttribute("data-colon", "shown");
  await expect(setup.device.mainScreen().getByTestId("field-message")).toHaveText("RA lead off");
  await expectScreenshot(page, "monitoring-leads-off", PREFIX);
});

test("B8-SPO-011 B8-CO2-010 B8-TMP-004 monitor-b8-monitoring-probe-states baseline: the probe, the sampling line and the temperature probe taken off, Probe off in the SpO2 window, Check sample line in the CO2 window, No sensor detected in the temperature window, dashes in every value", async ({
  page,
  serverControl,
}) => {
  const setup = await openMonitoredScreen(page, serverControl, VALUES_SHOWN_AFTER_ON_MS);
  await takeOff(setup, ["spo2Probe", "co2Line", "tempProbe"]);
  await expect(setup.device.timeText()).toHaveAttribute("data-colon", "shown");
  await expect(setup.device.window("spo2").getByTestId("window-message")).toHaveText("Probe off");
  await expect(setup.device.window("co2").getByTestId("window-message")).toHaveText(
    "Check sample line",
  );
  await expect(setup.device.window("temp").getByTestId("window-message")).toHaveText(
    "No sensor detected",
  );
  await expectScreenshot(page, "monitoring-probe-states", PREFIX);
});

test("B8-ECG-050 B8-ECG-051 B8-ECG-003 monitor-b8-ecg-menu baseline: the ECG menu on its Setup tab with the three lead lists of the 5-wire cable, the buttons, Beat Volume with the speakers, Beat Source with the heart, Size and Hemo Sweep Speed, the greyed Update Lead Set, the tab HR/PR Alarms and the focus on ECG 1 Lead", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitoredScreen(page, serverControl, VALUES_SHOWN_AFTER_ON_MS);
  await device.touchScreenAt(HR_WINDOW);
  await expect(device.panelControl("ecg1Lead")).toHaveAttribute("data-focused", "true");
  await device.advance(PANEL_SETTLE_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "ecg-menu", PREFIX);
});

test("B8-SPO-021 B8-SPO-024 B8-SCR-086 monitor-b8-spo2-menu baseline: the SpO2 menu on its Setup tab with the list Averaging open at 8 s over the controls below it", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitoredScreen(page, serverControl, VALUES_SHOWN_AFTER_ON_MS);
  await device.touchScreenAt(SPO2_WINDOW);
  await expect(device.panelControl("size")).toHaveAttribute("data-focused", "true");
  await device.touchElement(device.panelControl("averaging"));
  await expect(device.panel()).toHaveAttribute("data-mode", "list");
  await device.advance(PANEL_SETTLE_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "spo2-menu", PREFIX);
});

test("B8-NBP-006 B8-NBP-023 B8-NBP-010 B8-SCR-065 monitor-b8-nibp-measuring baseline: a manual measurement in its step deflation at 105 mmHg, Cuff 105 at the bottom right of the NIBP window, the dashes of a monitor that has not measured, the key NIBP Cancel on quickKeyActive", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitoredScreen(page, serverControl, NIBP_AFTER_ON_MS, {
    nibp: true,
  });
  await device.touchElement(device.menuKey("nibpStart"));
  await advanceTogether(device, serverControl, NIBP_STEPS_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expect(device.window("nibp").getByTestId("nibp-cuff")).toHaveText("Cuff 105");
  await expect(device.window("nibp").getByTestId("window-nibp-primary")).toHaveText("---/---");
  await expect(device.menuKey("nibpStart")).toContainText("Cancel");
  await expectScreenshot(page, "nibp-measuring", PREFIX);
});

test("B8-NBP-002 B8-NBP-005 B8-NBP-007 B8-NBP-011 B8-NBP-027 B8-NBP-028 B8-NBP-043 monitor-b8-nibp-result-auto baseline: Cycle Time set to 1 min, NIBP Auto started, the first result 126/ 81 (96) of the server patient, the bar 0 [bar] 1 min about 30 % filled and no mode text, NIBP Auto Stop on quickKeyActive, the cuff empty", async ({
  page,
  serverControl,
}) => {
  const setup = await openMonitoredScreen(page, serverControl, NIBP_AFTER_ON_MS, { nibp: true });
  const { device } = setup;
  await device.touchScreenAt(NIBP_WINDOW);
  await expect(device.panelControl("nibpAuto")).toHaveAttribute("data-focused", "true");
  await device.touchElement(device.panelControl("cycleTime"));
  await expect(device.panel()).toHaveAttribute("data-mode", "list");
  for (let scrolled = 0; scrolled < LIST_ROWS_ABOVE_FIRST; scrolled += 1) {
    await device.touchElement(device.panel().getByTestId("scroll-arrow-up"));
  }
  await expect(device.panel().getByTestId("list-row").first()).toHaveText("1 min");
  await device.touchElement(device.panel().getByTestId("list-row").first());
  await expect(device.panel()).toHaveAttribute("data-mode", "panel");
  await device.touchElement(device.panelExit());
  await expect(device.panel()).toHaveCount(0);
  await device.touchElement(device.menuKey("nibpAuto"));
  await advanceTogether(device, serverControl, NIBP_EMPTY_CUFF_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expect(device.window("nibp").getByTestId("window-nibp-primary")).toHaveText("126/ 81");
  await expect(device.window("nibp").getByTestId("window-nibp-secondary")).toHaveText("(96)");
  await expect.poll(() => setup.instructor.eventsOfType("nibpMeasured")).toHaveLength(1);
  await expect(device.window("nibp").getByTestId("nibp-bar-text")).toHaveText("1 min");
  await expect(device.menuKey("nibpAuto")).toContainText("Stop");
  await expectScreenshot(page, "nibp-result-auto", PREFIX);
});

test("B8-NBP-060 B8-NBP-061 B8-NBP-062 B8-NBP-009 B8-SCR-043 monitor-b8-nibp-failed baseline: the failure timeOut armed by the instructor, the window message Long meas. time in place of the limits, the dashes, the bottom text Manual, the cuff empty", async ({
  page,
  serverControl,
}) => {
  const setup = await openMonitoredScreen(page, serverControl, NIBP_AFTER_ON_MS, { nibp: true });
  const { device } = setup;
  await armNibpFailure(setup, "timeOut");
  await device.touchElement(device.menuKey("nibpStart"));
  await advanceTogether(device, serverControl, NIBP_EMPTY_CUFF_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expect(device.window("nibp").getByTestId("window-message")).toHaveText("Long meas. time");
  await expect(device.window("nibp").getByTestId("window-nibp-primary")).toHaveText("---/---");
  await expect.poll(() => setup.instructor.eventsOfType("nibpFailed")).toHaveLength(1);
  await expectScreenshot(page, "nibp-failed", PREFIX);
});

test("B8-NBP-070 B8-NBP-071 B8-NBP-012 B8-NBP-075 B8-SCR-086 monitor-b8-nibp-menu baseline: the NIBP menu on its Setup tab with the list Cycle Time open at 15 min, the NIBP Auto key with the stopwatch left of its label, Start Manual NIBP with the cuff, Cuff Size with the pale asterisk and Init. Pressure greyed at 135", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitoredScreen(page, serverControl, NIBP_AFTER_ON_MS, {
    nibp: true,
  });
  await device.touchScreenAt(NIBP_WINDOW);
  await expect(device.panelControl("nibpAuto")).toHaveAttribute("data-focused", "true");
  await device.touchElement(device.panelControl("cycleTime"));
  await expect(device.panel()).toHaveAttribute("data-mode", "list");
  await device.advance(PANEL_SETTLE_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "nibp-menu", PREFIX);
});

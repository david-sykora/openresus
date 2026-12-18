import { expect, test } from "../fixtures/test.js";
import { moveBy, openAlarmScreen } from "../support/monitor-b8-alarm-steps.js";
import { openMainScreen } from "../support/monitor-b8-visual.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { StagePoint } from "../pages/monitor-b8.page.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-b8";

/** The middle of the keys of the main menu bar and of the places of the screen, in logical px (B8-SCR-049 to B8-SCR-061). */
const KEYS = {
  monitorSetup: { x: 268, y: 988 },
  procedures: { x: 379, y: 988 },
} as const;

const HR_WINDOW: StagePoint = { x: 1119, y: 214 };
const SPO2_WINDOW: StagePoint = { x: 1119, y: 426 };
const CO2_WINDOW: StagePoint = { x: 1119, y: 639 };
const TEMPERATURE_WINDOW: StagePoint = { x: 801, y: 851 };

/** The tab `Defaults`/`& Service` and the button `Colors` of Monitor Setup (B8-OPT-021). */
const DEFAULTS_TAB: StagePoint = { x: 243, y: 174 };
const COLORS_BUTTON: StagePoint = { x: 151, y: 329 };

/**
 * Time after the touch that shows the notice at which it is captured: 1.0 s, which keeps the colon
 * of the time in the same half second and leaves 2.0 s before the notice ends (B8-OPT-003).
 */
const NOTICE_CAPTURE_MS = 1000;

/**
 * Time after a menu opens at which it is captured: 1.5 s. The sweeps restart at the left edge of
 * the narrower waveform area when the panel opens (B8-SCR-033) and the page draws no frame along the
 * wait, so the capture waits that long for them to be drawn from the samplers. The alarm scenario
 * starts at 33.75 s of the session (`ALARM_AFTER_ON_MS`), so the colon of the time is shown from
 * 35.0 to 35.5 s and the capture at 35.25 s is 250 ms from both of its edges.
 */
const ALARM_PANEL_SETTLE_MS = 1500;

test.beforeEach(() => {
  requireVisualContainer();
});

test("B8-SCR-049 B8-SCR-062 B8-SCR-063 B8-SCR-064 B8-SCR-079 monitor-b8-menubar-focus baseline: the main screen with the twelve keys of the menu bar in their fill groups, white labels, dark icons, and the yellow focus outline on the Trends key reached with the knob", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMainScreen(page, serverControl, "factory");
  await device.focusStage();
  for (let step = 0; step < 7; step += 1) {
    await page.keyboard.press("ArrowUp");
  }
  await expect(device.menuKey("trends")).toHaveAttribute("data-focused", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "menubar-focus", PREFIX);
});

test("B8-OPT-020 B8-OPT-021 B8-SCR-052 B8-SCR-068 B8-SCR-069 B8-SCR-073 B8-SCR-076 B8-SCR-079 monitor-b8-monitor-setup baseline: the Monitor Setup panel on the Main Setup tab with the nine buttons and their chevrons, the person icon, the footer with Close and the focus on Screen Setup, the waveforms in x 642..958", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMainScreen(page, serverControl, "factory");
  await device.touchScreenAt(KEYS.monitorSetup);
  await expect(device.panelControl("screenSetup")).toHaveAttribute("data-focused", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "monitor-setup", PREFIX);
});

test("B8-OPT-023 B8-SCR-069 B8-SCR-084 monitor-b8-monitor-setup-defaults baseline: the Defaults & Service tab selected with its four buttons in the left column and the focus on Default Setup", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMainScreen(page, serverControl, "factory");
  await device.touchScreenAt(KEYS.monitorSetup);
  await device.touchScreenAt(DEFAULTS_TAB);
  await expect(device.panelControl("defaultSetup")).toHaveAttribute("data-focused", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "monitor-setup-defaults", PREFIX);
});

test("B8-OPT-050 B8-OPT-051 B8-OPT-053 B8-SCR-069 B8-SCR-075 monitor-b8-procedures baseline: Procedures without a tab row, Catheter Insertion and Wedge disabled as an outline with grey text, the focus on Cardiac Output", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMainScreen(page, serverControl, "factory");
  await device.touchScreenAt(KEYS.procedures);
  await expect(device.panelControl("cardiacOutput")).toHaveAttribute("data-focused", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "procedures", PREFIX);
});

test("B8-OPT-022 B8-OPT-001 B8-OPT-008 monitor-b8-panel-notice baseline: a button of Monitor Setup touched, the Not Implemented notice in the alarm area, the panel unchanged and the focus on Colors", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMainScreen(page, serverControl, "factory");
  await device.touchScreenAt(KEYS.monitorSetup);
  await device.touchScreenAt(COLORS_BUTTON);
  await device.advance(NOTICE_CAPTURE_MS);
  await expect(device.messageBoxes()).toHaveCount(1);
  await expect(device.panelControl("colors")).toHaveAttribute("data-focused", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await device.unlockAudio();
  await expectScreenshot(page, "panel-notice", PREFIX);
});

test("B8-ECG-050 B8-ECG-003 B8-SCR-070 B8-SCR-081 monitor-b8-ecg-shell baseline: the ECG menu opened from the HR window of a patient without a cable, with the submenu tabs ECG, ST, QT, Arrhythmia, the tabs Setup, Advanced, HR/PR Alarms, PVC/SVC Alarms, the three lead lists greyed and the focus on Va Lead Position", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMainScreen(page, serverControl, "factory");
  await device.touchScreenAt(HR_WINDOW);
  await expect(device.panelControl("vaLeadPosition")).toHaveAttribute("data-focused", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "ecg-shell", PREFIX);
});

test("B8-ALM-160 B8-ALM-162 B8-ALM-163 B8-ALM-166 monitor-b8-alarms-setup-limits baseline: Alarms Setup on its tab Alarm Limits, one narrow card per alarm that is on (a label key over a black column with its high and low limit and the line at the current value), Auto Limits, Default Limits, Undo Settings greyed and Close", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await device.touchElement(device.menuKey("alarmsSetup"));
  await expect(device.panel()).toHaveAttribute("data-menu", "alarmsSetup");
  await moveBy(setup, ALARM_PANEL_SETTLE_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "alarms-setup-limits", PREFIX);
});

test("B8-ALM-167 B8-ALM-168 B8-SCR-084 monitor-b8-alarms-setup-priorities baseline: the tab Alarm Priorities with the groups ECG, Invasive Pressures and Other Parameters, the rows of the group ECG with their priorities and the focus on the first row", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await device.touchElement(device.menuKey("alarmsSetup"));
  await device.touchElement(device.panelTab("alarmPriorities"));
  await expect(device.panelTab("alarmPriorities")).toHaveAttribute("data-selected", "true");
  await moveBy(setup, ALARM_PANEL_SETTLE_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "alarms-setup-priorities", PREFIX);
});

test("B8-ALM-169 B8-ALM-150 B8-SCR-084 monitor-b8-alarms-setup-audible baseline: the tab Audible & Visual with the keys and the radio group None selected in the left column, the volume block at the right with the white and the blue bell and the three spinners", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await device.touchElement(device.menuKey("alarmsSetup"));
  await device.touchElement(device.panelTab("audibleVisual"));
  await expect(device.panelTab("audibleVisual")).toHaveAttribute("data-selected", "true");
  await moveBy(setup, ALARM_PANEL_SETTLE_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "alarms-setup-audible", PREFIX);
});

test("B8-ALM-180 B8-ALM-181 B8-ECG-050 monitor-b8-ecg-hr-pr-alarms baseline: the ECG menu on its tab HR/PR Alarms with the table of HR(ECG) Tachy/Brady, Critical Tachy/Brady and PR(SpO2), their limits and Alarm on boxes, and Delays Info", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await device.touchScreenAt(HR_WINDOW);
  await device.touchElement(device.panelTab("hrPrAlarms"));
  await expect(device.panelTab("hrPrAlarms")).toHaveAttribute("data-selected", "true");
  await moveBy(setup, ALARM_PANEL_SETTLE_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "ecg-hr-pr-alarms", PREFIX);
});

test("B8-ALM-182 B8-SPO-021 monitor-b8-spo2-alarms baseline: the SpO2 menu on its tab Alarms with the columns SpO2, SpO2 Critical and PR SpO2, each with its high spinner, scale, low spinner and the list Alarm On/Alarm Off, and Delays Info", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await device.touchScreenAt(SPO2_WINDOW);
  await device.touchElement(device.panelTab("alarms"));
  await expect(device.panelTab("alarms")).toHaveAttribute("data-selected", "true");
  await moveBy(setup, ALARM_PANEL_SETTLE_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "spo2-alarms", PREFIX);
});

test("B8-CO2-014 B8-CO2-015 B8-CO2-006 B8-SCR-081 monitor-b8-co2-menu baseline: the CO2 menu on its Setup tab with its controls and the focus on the first of them", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await device.touchScreenAt(CO2_WINDOW);
  await expect(device.panel()).toHaveAttribute("data-menu", "co2");
  await moveBy(setup, ALARM_PANEL_SETTLE_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "co2-menu", PREFIX);
});

test("B8-TMP-006 B8-TMP-007 B8-SCR-081 monitor-b8-temperature-menu baseline: the temperature menu on its Setup tab with its controls and the focus on the first of them", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await device.touchScreenAt(TEMPERATURE_WINDOW);
  await expect(device.panel()).toHaveAttribute("data-menu", "temperature");
  await moveBy(setup, ALARM_PANEL_SETTLE_MS);
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "temperature-menu", PREFIX);
});

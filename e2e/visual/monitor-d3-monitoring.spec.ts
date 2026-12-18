import { expect, test } from "../fixtures/test.js";
import { advanceInSteps, attachD3Ecg } from "../support/monitor-d3-steps.js";
import {
  AFTER_TRIGGER_MS,
  ALL_SENSORS_CAPTURE_MS,
  RELEARNED_CAPTURE_MS,
  RUNTIME_AT_ALL_SENSORS,
  RUNTIME_AT_RELEARNED,
  STEP_MS,
  openMonitored,
} from "../support/monitor-d3-visual.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-d3";

test.beforeEach(() => {
  requireVisualContainer();
});

test("D3-ECG-020 D3-ECG-025 D3-ECG-040 D3-ECG-041 D3-ECG-045 monitor-d3-monitoring-ecg baseline: Monitor mode, the als-training profile, cable and pads on, sinus rhythm after the relearn: II X 1 Therapy Notch 50 Hz and the 52.5 px bar, the trace, the HR 75 large with limits 120 and 50", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    RELEARNED_CAPTURE_MS,
    { pads: true },
  );
  await expect(device.runtime()).toHaveText(RUNTIME_AT_RELEARNED);
  await expect(device.heartRate()).toHaveText("75");
  await expect(device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
  // The CO2 start-up (2.0 to 22.0 s) is in the prompt area (D3-CO2-002, D3-MSG-004).
  await expect(device.prompt()).toHaveText("CO2 Startup");
  await device.unlockAudio();
  await expectScreenshot(page, "monitoring-ecg", PREFIX);
});

test("D3-ECG-007 D3-ECG-050 D3-ECG-051 D3-ECG-052 monitor-d3-monitoring-learning baseline: a lead change after the relearn: III, Learning ECG in the prompt area, the HR as three bars", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    ALL_SENSORS_CAPTURE_MS,
    { pads: true },
  );
  // The CO2 prompts are over (30 s), so Learning ECG of the lead change is the one that shows.
  await device.pressKey("Lead Select");
  await advanceInSteps(device, serverControl, AFTER_TRIGGER_MS, STEP_MS);
  await expect(device.ecgLabel("lead-label")).toHaveText("III");
  await expect(device.prompt()).toHaveText("Learning ECG");
  await expect(device.heartRateBars()).toHaveCount(3);
  await expect(device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
  await device.unlockAudio();
  await expectScreenshot(page, "monitoring-learning", PREFIX);
});

test("D3-ECG-009 D3-ECG-031 D3-ECG-040 monitor-d3-monitoring-manual-pads baseline: Manual Defib with the pads on: Pads, X 1, Therapy, the pads ECG and the HR 75 in valueXL in the block y 47..257", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Manual Defib",
    RELEARNED_CAPTURE_MS,
    { pads: true },
  );
  await expect(device.ecgLabel("lead-label")).toHaveText("Pads");
  await expect(device.heartRate()).toHaveText("75");
  await expect(device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
  await device.unlockAudio();
  await expectScreenshot(page, "monitoring-manual-pads", PREFIX);
});

test("D3-ECG-027 D3-ECG-060 D3-ECG-043 monitor-d3-monitoring-lead-off baseline: an electrode off for 2.25 s: the trace to the left of the write position and the dashed line from it on, the HR as three bars", async ({
  page,
  serverControl,
}) => {
  const { device, instructor } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    RELEARNED_CAPTURE_MS,
    { pads: true },
  );
  await attachD3Ecg(instructor, ["LL"]);
  await advanceInSteps(device, serverControl, AFTER_TRIGGER_MS - 250, STEP_MS);
  await expect(device.heartRateBars()).toHaveCount(3);
  await expect(device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
  await device.unlockAudio();
  await expectScreenshot(page, "monitoring-lead-off", PREFIX);
});

test("D3-ECG-040 D3-ECG-046 D3-ECG-091 D3-SCR-124 OQ-2423 monitor-d3-monitoring-pvcs baseline: Arrhythmia On: the line PVCs 0 at the right under the heart in the ECG block, Learning ECG after the relearn it starts", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    ALL_SENSORS_CAPTURE_MS,
    { pads: true },
  );
  await device.turnKnob(5);
  await device.pressKnob();
  await device.turnKnob(5);
  await device.pressKnob();
  await expect(device.panel()).toHaveAttribute("data-menu", "arrhythmia");
  await device.pressKnob();
  await device.turnKnob(-1);
  await device.pressKnob();
  await device.pressKey("Menu");
  await advanceInSteps(device, serverControl, AFTER_TRIGGER_MS, STEP_MS);
  await expect(device.part("block-ecgBlock").getByTestId("pvcs-value")).toHaveText("0");
  await expect(device.prompt()).toHaveText("Learning ECG");
  await expect(device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
  await device.unlockAudio();
  await expectScreenshot(page, "monitoring-pvcs", PREFIX);
});

test("D3-ECG-101 D3-ECG-012 D3-SCR-073 monitor-d3-menu-ecg-setup baseline: ECG Setup over the lower screen with the Lead Set list open: 3-Lead and 5-Lead, Para. Alarm >> enabled", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    RELEARNED_CAPTURE_MS,
    { pads: true },
  );
  await device.turnKnob(5);
  await device.pressKnob();
  await expect(device.panel()).toHaveAttribute("data-menu", "ecgSetup");
  await device.turnKnob(4);
  await device.pressKnob();
  await expect(device.panelItem("leadSet")).toHaveAttribute("data-focused", "true");
  await device.unlockAudio();
  await expectScreenshot(page, "menu-ecg-setup", PREFIX);
});

test("D3-ECG-093 D3-ECG-094 D3-SCR-074 monitor-d3-menu-arrh-threshold baseline: Arrh. Threshold, twelve items in two columns of six, Extreme Tachy 160 and Extreme Brady 35 for Adu, Previous Menu and Exit", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    RELEARNED_CAPTURE_MS,
    { pads: true },
  );
  await device.turnKnob(5);
  await device.pressKnob();
  await device.turnKnob(5);
  await device.pressKnob();
  await device.turnKnob(3);
  await device.pressKnob();
  await expect(device.panel()).toHaveAttribute("data-menu", "arrhThreshold");
  await device.unlockAudio();
  await expectScreenshot(page, "menu-arrh-threshold", PREFIX);
});

test("D3-SPO-001 D3-SPO-002 D3-SPO-009 D3-SPO-011 D3-CO2-001 D3-CO2-004 D3-CO2-008 D3-ECG-244 D3-SCR-034 D3-SCR-122 D3-SCR-123 monitor-d3-monitoring-all-sensors baseline: Monitor mode, the als-training profile, cable, pads, probe and sampling line on, after the CO2 zeroing and the first breath: the pleth with SpO2 and PR and the perfusion meter, the capnogram with EtCO2, awRR and Fi", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    ALL_SENSORS_CAPTURE_MS,
    { pads: true, sensors: true },
  );
  await expect(device.runtime()).toHaveText(RUNTIME_AT_ALL_SENSORS);
  await expect(device.heartRate()).toHaveText("75");
  await expect(device.blockValue("spo2Block")).toHaveText(/^\d+$/u);
  await expect(device.blockValue("prBlock")).toHaveText("75");
  await expect(device.blockValue("co2Block")).toHaveText(/^\d+$/u);
  await expect(device.co2SecondaryValues()).toHaveCount(2);
  await expect(device.perfusionFill()).toHaveCount(1);
  await expect(device.prompt()).toHaveCount(0);
  await expect(device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
  await device.unlockAudio();
  await expectScreenshot(page, "monitoring-all-sensors", PREFIX);
});

test("D3-ECG-246 D3-CO2-001 D3-CO2-008 D3-CO2-009 D3-CO2-011 monitor-d3-monitoring-manual-aux baseline: Manual Defib with the pads on and Monitor Para. CO2 of als-training: the capnogram in the auxiliary row with its scale and the CO2 block with EtCO2, awRR and Fi", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Manual Defib",
    ALL_SENSORS_CAPTURE_MS,
    { pads: true, sensors: true },
  );
  await expect(device.part("row-auxWave")).toHaveAttribute("data-kind", "co2");
  await expect(device.blockValue("co2Block")).toHaveText(/^\d+$/u);
  await expect(device.co2SecondaryValues()).toHaveCount(2);
  await expect(device.prompt()).toHaveCount(0);
  await expect(device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
  await device.unlockAudio();
  await expectScreenshot(page, "monitoring-manual-aux", PREFIX);
});

test("D3-ECG-245 D3-SPO-001 D3-SPO-009 monitor-d3-monitoring-pacer baseline: Pacer mode with the cable, pads, probe and sampling line on: wave 1 and the pleth of wave 2 with the ECG, SpO2 and PR blocks above the pacer window", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Pacer",
    ALL_SENSORS_CAPTURE_MS,
    { pads: true, sensors: true },
  );
  await expect(device.part("row-wave2")).toHaveAttribute("data-kind", "pleth");
  await expect(device.blockValue("spo2Block")).toHaveText(/^\d+$/u);
  await expect(device.part("block-co2Block")).toHaveCount(0);
  await expect(device.prompt()).toHaveCount(0);
  await expect(device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
  await device.unlockAudio();
  await expectScreenshot(page, "monitoring-pacer", PREFIX);
});

test("D3-SPO-020 D3-SPO-021 D3-SCR-073 monitor-d3-menu-spo2-setup baseline: SpO2 Setup over the lower screen with the Sensitivity list open: High, Med and Low, Para. Alarm >> enabled", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    RELEARNED_CAPTURE_MS,
    { pads: true, sensors: true },
  );
  await device.turnKnob(6);
  await device.pressKnob();
  await expect(device.panel()).toHaveAttribute("data-menu", "spo2Setup");
  await device.turnKnob(2);
  await device.pressKnob();
  await expect(device.panelItem("sensitivity")).toHaveAttribute("data-focused", "true");
  await expect(device.panelItem("paraAlarm")).toHaveAttribute("data-disabled", "false");
  await device.unlockAudio();
  await expectScreenshot(page, "menu-spo2-setup", PREFIX);
});

test("D3-CO2-014 D3-CO2-011 D3-SCR-073 monitor-d3-menu-co2-setup baseline: CO2 Setup over the lower screen with the Scale list open: 15 to 80 with 50 highlighted, Others >> and Para. Alarm >> enabled", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    RELEARNED_CAPTURE_MS,
    { pads: true, sensors: true },
  );
  await device.turnKnob(8);
  await device.pressKnob();
  await expect(device.panel()).toHaveAttribute("data-menu", "co2Setup");
  await device.turnKnob(2);
  await device.pressKnob();
  await expect(device.panelItem("scale")).toHaveAttribute("data-focused", "true");
  await expect(device.panelItem("paraAlarm")).toHaveAttribute("data-disabled", "false");
  await device.unlockAudio();
  await expectScreenshot(page, "menu-co2-setup", PREFIX);
});

test("D3-NBP-001 D3-NBP-003 D3-NBP-020 D3-NBP-021 D3-NBP-023 D3-SCR-125 OQ-2436 monitor-d3-nibp-measuring baseline: Monitor mode with the cuff on, the NIBP key pressed at 19.75 s and the step deflation 16 s later: the large live pressure 110 with Cuff to its left, the dim no-value bars of the two positions with the slash, no mean, the time and the mode text Manual", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    RELEARNED_CAPTURE_MS,
    { pads: true, cuff: true },
  );
  await device.pressKey("NIBP");
  // 1.0 s of pump start, the inflation to 160 mmHg ends at 9.0 s, the steps of 1.6 s (75 per minute) end at 15.4 s with 110 mmHg: the capture is 0.6 s after a step and 1.0 s before the next.
  await advanceInSteps(device, serverControl, 16_000, STEP_MS);
  await expect(device.nibp("nibp-cuff-label")).toHaveText("Cuff");
  await expect(device.nibp("nibp-cuff-value")).toHaveText("110");
  await expect(device.nibp("nibp-mode")).toHaveText("Manual");
  await expect(device.nibpBars()).toHaveCount(6);
  await expect(device.prompt()).toHaveCount(0);
  await expect(device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
  await device.unlockAudio();
  await expectScreenshot(page, "nibp-measuring", PREFIX);
});

test("D3-NBP-001 D3-NBP-005 D3-NBP-012 D3-NBP-026 D3-NBP-051 D3-SCR-125 OQ-2436 monitor-d3-nibp-result baseline: Interval 5 min chosen in NIBP Setup, the NIBP key pressed at 59.75 s and the result 32 s later: Auto, 120 /80 and (93) with the time of the result 12:01, the cuff empty, the prompt gone", async ({
  page,
  serverControl,
}) => {
  // 92 s of device time in steps of 0.4 s.
  test.setTimeout(180_000);
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    RELEARNED_CAPTURE_MS,
    { pads: true, cuff: true },
  );
  await device.turnKnob(9);
  await device.pressKnob();
  await expect(device.panel()).toHaveAttribute("data-menu", "nibpSetup");
  await device.turnKnob(2);
  await device.pressKnob();
  await device.turnKnob(5);
  await device.pressKnob();
  await expect(device.panelItem("interval")).toContainText("5 min");
  await device.pressKey("Menu");
  await expect(device.panel()).toHaveCount(0);
  // 40 s later (a whole number of 4 s) the time of day is 12:00:59 and the result gets the time 12:01.
  await advanceInSteps(device, serverControl, 40_000, STEP_MS);
  await device.pressKey("NIBP");
  // The result comes at 23.4 s (9.0 s of inflation, nine steps of 1.6 s) and the cuff is empty at 24.8 s.
  await advanceInSteps(device, serverControl, 32_000, STEP_MS);
  await expect(device.nibp("nibp-mode")).toHaveText("Auto");
  await expect(device.nibp("nibp-sysdia")).toHaveText(/^\d+ \/\d+$/u);
  await expect(device.nibp("nibp-mean")).toHaveText(/^\(\d+\)$/u);
  await expect(device.nibp("nibp-time")).toHaveText("12:01");
  await expect(device.nibp("nibp-prompt")).toHaveCount(0);
  await expect(device.nibp("nibp-cuff-value")).toHaveCount(0);
  await expect(device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
  await device.unlockAudio();
  await expectScreenshot(page, "nibp-result", PREFIX);
});

test("D3-NBP-050 D3-NBP-051 D3-NBP-030 D3-SCR-073 monitor-d3-menu-nibp-setup baseline: NIBP Setup over the lower screen with the Interval list open: Manual to 3 min with Manual highlighted and the six rows that fit, Initial Pressure 160, NIBP STAT, Para. Alarm >> enabled", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    RELEARNED_CAPTURE_MS,
    { pads: true, cuff: true },
  );
  await device.turnKnob(9);
  await device.pressKnob();
  await expect(device.panel()).toHaveAttribute("data-menu", "nibpSetup");
  await device.turnKnob(2);
  await device.pressKnob();
  await expect(device.panelItem("interval")).toHaveAttribute("data-focused", "true");
  await expect(device.panelItem("initialPressure")).toContainText("160");
  await expect(device.panelItem("paraAlarm")).toHaveAttribute("data-disabled", "false");
  await device.unlockAudio();
  await expectScreenshot(page, "menu-nibp-setup", PREFIX);
});

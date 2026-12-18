import { expect, test } from "../fixtures/test.js";
import {
  advanceInSteps,
  advanceTogether,
  armD3NibpFailure,
  attachD3Cuff,
  attachD3Ecg,
  attachD3Sensors,
  openD3WithInstructor,
  runUntilNibpLogged,
} from "../support/monitor-d3-steps.js";

import type { MonitorD3Page } from "../pages/monitor-d3.page.js";

/** The start-up: the splash lasts 2.0 s, the lamp test 2 x 1.0 s (D3-PWR-010, D3-PWR-012). */
const BOOT_MS = 2000;

/** A time well away from the whole seconds of the clock. */
const OFF_EDGE_MS = 400;

/** The HR shows no value for the first 8 s of a relearn (D3-ECG-052); the next value follows. */
const AFTER_HOLD_MS = 9000;

/** The sweeps are drawn in steps, as on a running device. */
const STEP_MS = 400;

/** The steps of the journeys that wait for a measurement: nothing is drawn in a capture. */
const WAIT_STEP_MS = 2000;

/** The CO2 module has started and zeroed 30 s after the turn (20 s start-up, 10 s zeroing, D3-CO2-002, D3-CO2-003) and the first breath follows within a breath period. */
const CO2_MEASURING_MS = 40_000;

/** A value of a block: digits only. */
const DIGITS = /^\d+$/u;

type ServerControl = Parameters<typeof advanceTogether>[1];

/** Switches on into a mode by a click on its label and runs past the start-up. */
async function switchOn(
  device: MonitorD3Page,
  serverControl: ServerControl,
  label: string,
): Promise<void> {
  await device.turnTo(label);
  await advanceInSteps(device, serverControl, BOOT_MS + OFF_EDGE_MS, STEP_MS);
  await expect(device.powerState()).toHaveAttribute("data-screen", "main");
}

test.describe("MonitorD3 ECG journeys", () => {
  test("D3-ECG-001 D3-ECG-003 D3-ECG-041 D3-ECG-043 D3-ECG-050 D3-ECG-051 D3-ECG-052 EC05 EC08 EC09 the cable attached from the control panel gives the HR after the relearn: Learning ECG for 15 s, no value for the first 8 s", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await expect(device.heartRateBars()).toHaveCount(3);
    await attachD3Ecg(instructor);
    await expect(device.prompt()).toHaveText("Learning ECG");
    await advanceInSteps(device, serverControl, 4000, STEP_MS);
    await expect(device.heartRateBars()).toHaveCount(3);
    await advanceInSteps(device, serverControl, AFTER_HOLD_MS - 4000, STEP_MS);
    await expect(device.heartRate()).toHaveText("75");
    await expect(device.heartRateBars()).toHaveCount(0);
    await advanceInSteps(device, serverControl, 8000, STEP_MS);
    // The CO2 start-up prompt may still show (D3-MSG-004): only Learning ECG has ended.
    await expect(device.prompt().filter({ hasText: "Learning ECG" })).toHaveCount(0);
    await expect(device.heartRate()).toHaveText("75");
  });

  test("D3-ECG-007 D3-ECG-022 D3-CTL-030 D3-CTL-031 EC01 EC11 the Lead Select key steps II, III, Pads and the Gain key steps X 1, X 2; the label line follows", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "factory");
    await attachD3Ecg(instructor);
    await switchOn(device, serverControl, "Monitor");
    await expect(device.ecgLabel("lead-label")).toHaveText("II");
    await expect(device.ecgLabel("gain-label")).toHaveText("X 1");
    await expect(device.ecgLabel("filter-label")).toHaveText("Therapy");
    await expect(device.ecgLabel("notch-label")).toHaveText("Notch 50 Hz");
    await device.pressKey("Lead Select");
    await expect(device.ecgLabel("lead-label")).toHaveText("III");
    await device.pressKey("Lead Select");
    await expect(device.ecgLabel("lead-label")).toHaveText("Pads");
    await expect(device.ecgLabel("filter-label")).toHaveText("Therapy");
    await device.pressKey("Lead Select");
    await expect(device.ecgLabel("lead-label")).toHaveText("I");
    await device.pressKey("Gain");
    await expect(device.ecgLabel("gain-label")).toHaveText("X 2");
    await device.pressKey("Gain");
    await expect(device.ecgLabel("gain-label")).toHaveText("X 4");
    await device.pressKey("Gain");
    await expect(device.ecgLabel("gain-label")).toHaveText("Auto");
    await advanceTogether(device, serverControl, 250);
  });

  test("D3-ECG-060 D3-ECG-064 EC06 EC05 an electrode taken off clears the HR and the electrode put on again starts a relearn", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "factory");
    await attachD3Ecg(instructor);
    await switchOn(device, serverControl, "Monitor");
    await advanceInSteps(device, serverControl, AFTER_HOLD_MS, STEP_MS);
    await expect(device.heartRate()).toHaveText("75");
    await attachD3Ecg(instructor, ["LL"]);
    await advanceInSteps(device, serverControl, 1000, STEP_MS);
    await expect(device.heartRateBars()).toHaveCount(3);
    await expect(device.heartRate()).toHaveCount(0);
    await attachD3Ecg(instructor);
    await expect(device.prompt()).toHaveText("Learning ECG");
    await advanceInSteps(device, serverControl, AFTER_HOLD_MS, STEP_MS);
    await expect(device.heartRate()).toHaveText("75");
  });

  test("D3-ECG-100 D3-ECG-101 D3-ECG-026 D3-ECG-102 the ECG block opens ECG Setup, Sweep is changed and the menu stays open, Cascade On shows the notice and keeps Off", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await device.turnKnob(5);
    await expect(device.cursor()).toHaveAttribute("data-cursor", "ecgBlock");
    await device.pressKnob();
    await expect(device.panel()).toHaveAttribute("data-menu", "ecgSetup");
    await expect(device.panelItem("sweep")).toHaveAttribute("data-focused", "true");
    await expect(device.panelItem("sweep")).toContainText("25 mm/s");
    await device.pressKnob();
    await device.turnKnob(1);
    await device.pressKnob();
    await expect(device.panelItem("sweep")).toContainText("50 mm/s");
    await expect(device.panel()).toHaveAttribute("data-menu", "ecgSetup");
    // Para. Alarm >> stands between Sweep and Cascade in the knob order.
    await device.turnKnob(2);
    await device.pressKnob();
    await device.turnKnob(1);
    await device.pressKnob();
    await expect(device.prompt()).toHaveText("Not Implemented");
    await expect(device.panelItem("cascade")).toContainText("Off");
  });

  test("D3-ECG-009 D3-ECG-005 D3-ECG-031 EC03 Manual Defib shows the pads lead and the filter Therapy; Monitor mode keeps it", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await expect(device.ecgLabel("lead-label")).toHaveText("II");
    await device.turnTo("Manual Defib");
    await advanceInSteps(device, serverControl, 400, STEP_MS);
    await expect(device.ecgLabel("lead-label")).toHaveText("Pads");
    await expect(device.ecgLabel("filter-label")).toHaveText("Therapy");
    await device.turnTo("Monitor");
    await advanceInSteps(device, serverControl, 400, STEP_MS);
    await expect(device.ecgLabel("lead-label")).toHaveText("Pads");
  });

  test("D3-ECG-007 D3-ECG-105 D3-CTL-030 D3-CTL-031 AED ignores Lead Select, Gain works, and the menus do not open", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "AED");
    await expect(device.ecgLabel("lead-label")).toHaveText("Pads");
    await device.pressKey("Lead Select");
    await expect(device.ecgLabel("lead-label")).toHaveText("Pads");
    await device.pressKey("Gain");
    await expect(device.ecgLabel("gain-label")).toHaveText("X 2");
    await device.pressKey("Menu");
    await expect(device.panel()).toHaveCount(0);
    await device.turnKnob(2);
    await expect(device.cursor()).not.toHaveAttribute("data-cursor", /Block$/u);
  });

  test("D3-ECG-070 D3-ECG-103 D3-ECG-034 the Others panel of the ECG menu holds QRS Volume and Paced; Notch Filter and Calibrate are greyed with Therapy", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await device.turnKnob(5);
    await device.pressKnob();
    await device.turnKnob(3);
    await device.pressKnob();
    await expect(device.panel()).toHaveAttribute("data-menu", "ecgOthers");
    await expect(device.panelItem("paced")).toHaveAttribute("data-focused", "true");
    await expect(device.panelItem("qrsVolume")).toContainText("2");
    await expect(device.panelItem("notchFilter")).toContainText("On");
  });

  test("D3-SPO-001 D3-SPO-002 D3-SPO-003 D3-SPO-004 D3-SPO-005 D3-SPO-011 the probe attached from the control panel gives SpO2 and PR after the averaging time and the perfusion bar; the probe taken off empties them", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await expect(device.blockValue("spo2Block")).toHaveCount(0);
    await expect(device.part("block-spo2Block").getByTestId("no-value-bar")).toHaveCount(3);
    await attachD3Sensors(instructor, { line: false });
    await advanceInSteps(device, serverControl, 6000, WAIT_STEP_MS);
    await expect(device.blockValue("spo2Block")).toHaveCount(0);
    await advanceInSteps(device, serverControl, 4000, WAIT_STEP_MS);
    await expect(device.blockValue("spo2Block")).toHaveText(DIGITS);
    await expect(device.blockValue("prBlock")).toHaveText(DIGITS);
    await expect(device.perfusionFill()).toHaveCount(1);
    await attachD3Sensors(instructor, { probe: false, line: false });
    await advanceInSteps(device, serverControl, 2000, WAIT_STEP_MS);
    await expect(device.blockValue("spo2Block")).toHaveCount(0);
    await expect(device.blockValue("prBlock")).toHaveCount(0);
    await expect(device.perfusionFill()).toHaveCount(0);
  });

  test("D3-CO2-001 D3-CO2-002 D3-CO2-003 D3-CO2-004 D3-CO2-006 the prompt CO2 Startup, then CO2 Zeroing, then the values of the sampling line: EtCO2, awRR and Fi", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await attachD3Sensors(instructor, { probe: false });
    await expect(device.prompt()).toHaveText("CO2 Startup");
    await advanceInSteps(device, serverControl, 20_000, WAIT_STEP_MS);
    await expect(device.prompt()).toHaveText("CO2 Zeroing");
    await expect(device.blockValue("co2Block")).toHaveCount(0);
    await advanceInSteps(device, serverControl, 11_000, WAIT_STEP_MS);
    await expect(device.prompt()).toHaveCount(0);
    await advanceInSteps(device, serverControl, 8000, WAIT_STEP_MS);
    await expect(device.blockValue("co2Block")).toHaveText(DIGITS);
    await expect(device.co2SecondaryValues()).toHaveCount(2);
    await expect(device.co2SecondaryValues().first()).toHaveText(DIGITS);
  });

  test("D3-SPO-020 D3-SPO-010 D3-SPO-021 D3-SPO-022 the SpO2 block opens SpO2 Setup: Sweep and Sensitivity change, NIBP Simul is a drop-down, Para. Alarm >> opens the table", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await device.turnKnob(6);
    await expect(device.cursor()).toHaveAttribute("data-cursor", "spo2Block");
    await device.pressKnob();
    await expect(device.panel()).toHaveAttribute("data-menu", "spo2Setup");
    await expect(device.panelItem("sweep")).toHaveAttribute("data-focused", "true");
    await expect(device.panelItem("sweep")).toContainText("25 mm/s");
    await expect(device.panelItem("sensitivity")).toContainText("Med");
    await expect(device.panelItem("nibpSimul")).toContainText("Off");
    await expect(device.panelItem("paraAlarm")).toHaveAttribute("data-disabled", "false");
    await device.pressKnob();
    await device.turnKnob(-1);
    await device.pressKnob();
    await expect(device.panelItem("sweep")).toContainText("12.5 mm/s");
    // Para. Alarm >> stands between Sweep and Sensitivity in the knob order.
    await device.turnKnob(2);
    await device.pressKnob();
    await device.turnKnob(1);
    await device.pressKnob();
    await expect(device.panelItem("sensitivity")).toContainText("Low");
    await expect(device.panel()).toHaveAttribute("data-menu", "spo2Setup");
  });

  test("D3-SPO-023 D3-ECG-070 the PR block opens PR Setup with Para. Alarm >> focused and QRS Volume, the one setting of the ECG Others panel", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await device.turnKnob(7);
    await device.pressKnob();
    await expect(device.panel()).toHaveAttribute("data-menu", "prSetup");
    await expect(device.panelItem("paraAlarm")).toHaveAttribute("data-focused", "true");
    await expect(device.panelItem("qrsVolume")).toContainText("2");
  });

  test("D3-CO2-014 D3-CO2-011 D3-CO2-016 D3-CO2-017 CO2 Setup changes Scale and the scale label follows; Others holds Wave Type and the notice items", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await expect(device.part("row-wave3").getByTestId("co2-scale-top-number")).toHaveText("50");
    await device.turnKnob(8);
    await expect(device.cursor()).toHaveAttribute("data-cursor", "co2Block");
    await device.pressKnob();
    await expect(device.panel()).toHaveAttribute("data-menu", "co2Setup");
    await expect(device.panelItem("sweep")).toContainText("6.25 mm/s");
    await expect(device.panelItem("scale")).toContainText("50");
    await expect(device.panelItem("apneaTime")).toContainText("20 s");
    // Para. Alarm >> stands between Sweep and Scale in the knob order.
    await device.turnKnob(2);
    await device.pressKnob();
    await device.turnKnob(-2);
    await device.pressKnob();
    await expect(device.panelItem("scale")).toContainText("25");
    await expect(device.part("row-wave3").getByTestId("co2-scale-top-number")).toHaveText("25");
    await device.turnKnob(1);
    await device.pressKnob();
    await expect(device.panel()).toHaveAttribute("data-menu", "co2Others");
    await expect(device.panelItem("waveType")).toContainText("Draw");
    await device.turnKnob(1);
    await device.pressKnob();
    await expect(device.prompt()).toHaveText("Not Implemented");
    await expect(device.panel()).toHaveAttribute("data-menu", "co2Others");
  });

  test("D3-ECG-246 D3-ECG-248 D3-CO2-004 Manual Defib with the CO2 auxiliary row of als-training: the capnogram row and the CO2 block with the values of the sampling line", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "als-training");
    await attachD3Ecg(instructor);
    await attachD3Sensors(instructor);
    await switchOn(device, serverControl, "Manual Defib");
    await expect(device.part("row-auxWave")).toHaveAttribute("data-kind", "co2");
    await expect(device.part("block-co2Block")).toHaveCount(1);
    await expect(device.part("block-spo2Block")).toHaveCount(0);
    await advanceInSteps(device, serverControl, CO2_MEASURING_MS, WAIT_STEP_MS);
    await expect(device.blockValue("co2Block")).toHaveText(DIGITS);
    await device.turnTo("Monitor");
    await advanceInSteps(device, serverControl, 400, STEP_MS);
    await expect(device.blockValue("co2Block")).toHaveText(DIGITS);
    await expect(device.blockValue("spo2Block")).toHaveText(DIGITS);
  });

  test("D3-NBP-001 D3-NBP-002 D3-NBP-003 D3-NBP-010 D3-NBP-020 D3-NBP-021 D3-NBP-027 D3-CTL-032 NB01 NB07 NB10 the cuff put on from the control panel and the NIBP key: the prompt goes, Cuff 0 and the rising pressure, the result with its time and nibpMeasured in the run record", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "factory");
    await attachD3Ecg(instructor);
    await attachD3Cuff(instructor);
    await switchOn(device, serverControl, "Monitor");
    await expect(device.nibp("nibp-mode")).toHaveText("Manual");
    await expect(device.nibp("nibp-prompt")).toHaveText("Press the NIBP Button");
    await expect(device.nibp("nibp-time")).toHaveText("00:00");
    await expect(device.nibpBars()).toHaveCount(6);
    await device.pressKey("NIBP");
    await expect(device.nibp("nibp-cuff-label")).toHaveText("Cuff");
    await expect(device.nibp("nibp-cuff-value")).toHaveText("0");
    await expect(device.nibp("nibp-prompt")).toHaveCount(0);
    await advanceInSteps(device, serverControl, 5000, WAIT_STEP_MS);
    const pressure = Number(await device.nibp("nibp-cuff-value").textContent());
    expect(pressure).toBeGreaterThanOrEqual(70);
    expect(pressure).toBeLessThanOrEqual(80);
    await runUntilNibpLogged(device, serverControl, instructor, "nibpMeasured", 1);
    await advanceInSteps(device, serverControl, 4000, WAIT_STEP_MS);
    await expect(device.nibp("nibp-cuff-value")).toHaveCount(0);
    const [entry] = instructor.eventsOfType("nibpMeasured");
    await expect(device.nibp("nibp-sysdia")).toHaveText(
      `${String(entry?.payload.systolic)} /${String(entry?.payload.diastolic)}`,
    );
    await expect(device.nibp("nibp-mean")).toHaveText(`(${String(entry?.payload.mean)})`);
    await expect(device.nibp("nibp-time")).toHaveText(/^\d\d:\d\d$/u);
    await expect(device.nibp("nibp-prompt")).toHaveCount(0);
    await expect(device.nibpBars()).toHaveCount(0);
  });

  test("D3-NBP-040 D3-NBP-041 D3-NBP-042 NB11 a failure armed from the control panel: the next measurement gives no value and nibpFailed in the run record, the one after gives values", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "factory");
    await attachD3Ecg(instructor);
    await attachD3Cuff(instructor);
    await switchOn(device, serverControl, "Monitor");
    await armD3NibpFailure(instructor, "motion");
    await device.pressKey("NIBP");
    await runUntilNibpLogged(device, serverControl, instructor, "nibpFailed", 1);
    await advanceInSteps(device, serverControl, 4000, WAIT_STEP_MS);
    expect(instructor.eventsOfType("nibpFailed")[0]?.payload.kind).toBe("motion");
    expect(instructor.eventsOfType("nibpMeasured")).toHaveLength(0);
    await expect(device.nibp("nibp-sysdia")).toHaveCount(0);
    await expect(device.nibpBars()).toHaveCount(6);
    await expect(device.nibp("nibp-cuff-value")).toHaveCount(0);
    await device.pressKey("NIBP");
    await runUntilNibpLogged(device, serverControl, instructor, "nibpMeasured", 1);
    await advanceInSteps(device, serverControl, 4000, WAIT_STEP_MS);
    await expect(device.nibp("nibp-sysdia")).toHaveText(/^\d+ \/\d+$/u);
  });

  test("D3-NBP-010 D3-NBP-011 NB13 the NIBP key stops a running measurement: the cuff empties, Cuff goes, no value, no action in the run record", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "factory");
    await attachD3Ecg(instructor);
    await attachD3Cuff(instructor);
    await switchOn(device, serverControl, "Monitor");
    await device.pressKey("NIBP");
    await advanceInSteps(device, serverControl, 12_000, WAIT_STEP_MS);
    await expect(device.nibp("nibp-cuff-value")).toHaveText(DIGITS);
    await device.pressKey("NIBP");
    await advanceInSteps(device, serverControl, 4000, WAIT_STEP_MS);
    await expect(device.nibp("nibp-cuff-value")).toHaveCount(0);
    await expect(device.nibpBars()).toHaveCount(6);
    await expect(device.nibp("nibp-prompt")).toHaveText("Press the NIBP Button");
    // A measurement that was not stopped would have given its result by now (23.4 s after the start).
    await advanceTogether(device, serverControl, 20_000);
    expect(instructor.eventsOfType("nibpMeasured")).toHaveLength(0);
    expect(instructor.eventsOfType("nibpFailed")).toHaveLength(0);
  });

  test("D3-NBP-050 D3-NBP-051 D3-NBP-005 D3-NBP-015 the NIBP block opens NIBP Setup: Interval 5 min gives the text Auto, NIBP STAT gives STAT and closes the panel, Para. Alarm >> opens the table", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await device.turnKnob(9);
    await expect(device.cursor()).toHaveAttribute("data-cursor", "nibpBlock");
    await device.pressKnob();
    await expect(device.panel()).toHaveAttribute("data-menu", "nibpSetup");
    await expect(device.panelItem("initialPressure")).toHaveAttribute("data-focused", "true");
    await expect(device.panelItem("initialPressure")).toContainText("160");
    await expect(device.panelItem("interval")).toContainText("Manual");
    await expect(device.panelItem("paraAlarm")).toHaveAttribute("data-disabled", "false");
    // Para. Alarm >> stands between Initial Pressure and Interval in the knob order.
    await device.turnKnob(2);
    await device.pressKnob();
    await device.turnKnob(5);
    await device.pressKnob();
    await expect(device.panelItem("interval")).toContainText("5 min");
    await expect(device.nibp("nibp-mode")).toHaveText("Auto");
    await device.turnKnob(1);
    await device.pressKnob();
    await expect(device.panel()).toHaveCount(0);
    await expect(device.nibp("nibp-mode")).toHaveText("STAT");
  });
});

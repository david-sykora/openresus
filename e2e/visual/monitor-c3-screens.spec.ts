import { expect, test } from "../fixtures/test.js";
import {
  attachEcg,
  attachSensors,
  openDevice,
  selectNeonate,
  startManualScene,
  startNibpScene,
} from "../support/monitor-c3-steps.js";
import { joinedDeviceId } from "../support/nibp-steps.js";
import { attachSinusOnCable } from "../support/twelve-lead-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { MonitorC3Page } from "../pages/monitor-c3.page.js";
import type { OpenedDevice } from "../support/monitor-c3-steps.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-c3";

/** Time after the On/Off press at which the splash screen shows (C3-PWR-010: +3.4 s to +7.6 s), 600 ms after the jog light went out. */
const SPLASH_AT_MS = 4_200;

/** Time after the On/Off press in the middle of the plain white screen (C3-PWR-010: +7.6 s to +11.7 s). */
const BLANK_AT_MS = 9_500;

/** Time after the On/Off press at which the softkey line is drawn with the labels of the start mode (C3-PWR-010: labels from +12.2 s to +13.2 s), 500 ms from both edges. */
const DRAWING_AT_MS = 12_700;

/** Time after the OK press at which the shutdown image stands, in the middle of its 6 s (C3-PWR-026). */
const SHUTDOWN_IMAGE_AT_MS = 3_000;

/** The time Monitor is held for the palette toggle (C3-CTL-018). */
const MONITOR_HOLD_MS = 3_000;

/** Detents of the jog dial from no highlight to the HR field: curve fields 1 to 4, then parameter field 1 (C3-SCR-046). */
const HR_FIELD_DETENTS = 5;

/** Detents of the jog dial from `Alarms` to `Signals` in the main menu (C3-OPT-029). */
const SIGNALS_DETENTS = 1;

/** Detents of the jog dial from no highlight to curve field 2 (C3-SCR-046). */
const CURVE2_DETENTS = 2;

/**
 * Time after the instructor attached the sensors until HR (5 s after the lead is valid), SpO2 and PR
 * (10 s), EtCO2 (5 s ready, then the first exhalation) show, in page milliseconds (C3-ECG-018,
 * C3-SPO-004, C3-CO2-002). The session clock of the device is re-measured once a minute of page time,
 * so a test keeps below that.
 */
const VALUES_SETTLE_MS = 16_000;

/** Time after the sensor was put on at which the oximeter still calibrates (C3-SPO-004: 10 s). */
const CALIBRATING_AFTER_MS = 3_000;

/** Presses of softkey 1 for the baseline of the QRS menu: the first opens it with Off, the second applies the volume 4 (C3-ECG-024). */
const QRS_MENU_PRESSES = 2;

/** Time after an electrode comes off until its text shows (C3-ECG-019: 1 s) plus a margin. */
const LEAD_OFF_TEXT_MS = 1_500;

/**
 * Page time after `Start` at which a measurement with the initial pressure of 180 mmHg is half
 * way down: it rose in 5.7 s and falls at 6 mmHg/s, so the bar stands at about 94 mmHg
 * (C3-NBP-009).
 */
const MID_DEFLATION_AFTER_START_MS = 20_000;

/**
 * Page time after `Start` at which a measurement at 90 mmHg (neonate) is over and its lockout has
 * run out: the result comes after 18.9 s and the lockout lasts 5 s (C3-NBP-009, C3-NBP-011).
 */
const NEONATE_RESULT_AND_LOCKOUT_MS = 24_500;

/** Page time after `Start` at which a measurement at 90 mmHg has ended with its result or failure, inside the lockout. */
const NEONATE_RESULT_MS = 19_500;

test.beforeEach(requireVisualContainer);

/**
 * Waits until the device shows what the attachments call for: the auto lead on lead II, the
 * calibrating oximeter and, with the CO2 line, no `CO2 No Sensor` any more. The page clock is
 * paused, so only after this the trace origins and the ready times do not depend on when the
 * snapshots arrived (TE-03).
 */
async function expectAttached(device: MonitorC3Page, co2Line: boolean): Promise<void> {
  await expect(device.screen().getByText("IIauto", { exact: true })).toBeVisible();
  await expect(device.screen().getByText("Oxi: Calibrating")).toBeVisible();
  if (co2Line) {
    await expect(device.screen().getByText("CO2 No Sensor")).toHaveCount(0);
  }
}

/** Switches the device on, attaches the ECG cable, the probe and the CO2 line and lets the values settle. */
async function startMonitoring(opened: OpenedDevice, co2Line = true): Promise<void> {
  await opened.device.boot();
  await attachEcg(opened.instructor);
  await attachSensors(opened.instructor, co2Line);
  await expectAttached(opened.device, co2Line);
  await opened.device.advance(VALUES_SETTLE_MS);
}

/** The patient of the transmission baselines: a beat every 1 000 ms, so a quiet instant exists in every period (as the 12-lead ECG baselines). */
const TX_RATE_BPM = 60;
const TX_BEAT_PERIOD_MS = 1_000;

/** The training profile starts the device at once (C3-PWR-095) and keeps the whole scene under 45 s of page time, before the socket of the page runs out of pings in the paused clock. */
const TX_PROFILE = "als-training";

/** Page time until HR shows (C3-ECG-018), until `Start` is ready (C3-L12-021) and until the analysis ended (C3-L12-031). */
const TX_HR_SETTLE_MS = 5_200;
const TX_START_AFTER_MS = 10_200;
const TX_ANALYSIS_ENDED_MS = 2_700;

/**
 * Time after `OK` in the destination dialog at which each phase is shot: at least 120 ms away from
 * the edges of the 0.5 s flash and of the phases (connecting 0..3 s, sending 3..8 s, result from 8 s;
 * C3-TX-007, C3-TX-008).
 */
const TX_CONNECTING_SHOT_MS = 250;
const TX_SENDING_SHOT_MS = 3_250;
const TX_RESULT_SHOT_MS = 8_250;

/** A device in the measured state of the 12-lead ECG with the grid frozen. */
async function measuredEcg12(opened: OpenedDevice): Promise<void> {
  await opened.device.boot();
  await attachSinusOnCable(opened.instructor, TX_RATE_BPM, "twelveLead");
  await expect(opened.device.screen().getByText("IIauto", { exact: true })).toBeVisible();
  await opened.device.advance(TX_HR_SETTLE_MS);
  await opened.device.press("Softkey 5");
  await expect(opened.device.ecg12Grid()).toBeVisible();
  await opened.device.advance(TX_START_AFTER_MS);
  await opened.device.press("Softkey 6");
  await opened.device.press("Softkey 6");
  await opened.device.advance(TX_ANALYSIS_ENDED_MS);
  await expect(opened.device.ecg12Band().getByText("D-ECG measured")).toBeVisible();
  await opened.device.advanceToQuietEcg12Frame({
    beatPeriodMs: TX_BEAT_PERIOD_MS,
    learnMs: 0,
    maxMs: 2_000,
  });
}

/** Takes the focus off the control and compares the page with the baseline. */
async function shootTransmission(opened: OpenedDevice, name: string): Promise<void> {
  await opened.device.releaseFocus();
  await expectScreenshot(opened.device.screen().page(), name, PREFIX);
}

test.describe("MonitorC3 screens at a frozen session time", () => {
  test("C3-PWR-011 splash screen with the wordmark, the module symbols and the status lines", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl);
    await device.unlockAudio();
    await device.press("On/Off");
    await device.advance(SPLASH_AT_MS);
    await expect(device.screen()).toHaveAttribute("data-screen", "splash");
    await expectScreenshot(page, "startup-splash", PREFIX);
  });

  test("C3-PWR-010 SC-004 the plain white screen after the splash screen", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl);
    await device.unlockAudio();
    await device.press("On/Off");
    await device.advance(BLANK_AT_MS);
    await expect(device.screen()).toHaveAttribute("data-screen", "blank");
    await expectScreenshot(page, "startup-blank", PREFIX);
  });

  test("C3-PWR-010 SC-005 the progressive draw: only the softkey line with its labels, the rest still white", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl);
    await device.unlockAudio();
    await device.press("On/Off");
    await device.advance(DRAWING_AT_MS);
    await expect(device.screen()).toHaveAttribute("data-screen", "drawing");
    await expectScreenshot(page, "startup-drawing", PREFIX);
  });

  test("C3-PWR-026 SC-008 the shutdown image after OK: Shutdown... with the hourglass", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl);
    await device.boot();
    await device.press("On/Off");
    await expect(device.messageLine().getByText("Power off?")).toBeVisible();
    await device.press("Softkey 4");
    await device.advance(SHUTDOWN_IMAGE_AT_MS);
    await expect(device.screen()).toHaveAttribute("data-screen", "shutdown");
    await expectScreenshot(page, "shutdown-image", PREFIX);
  });

  test("C3-SCR-076 monitoring view without sensors in the dark palette", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl);
    await device.boot();
    await device.advanceToMiddleOfSecond();
    await expectScreenshot(page, "monitoring-no-sensors", PREFIX);
  });

  test("C3-SCR-081 monitoring view without sensors in the light palette after Monitor held 3 s", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl);
    await device.boot();
    await device.hold("Monitor", MONITOR_HOLD_MS);
    await device.advanceToMiddleOfSecond();
    await expectScreenshot(page, "monitoring-no-sensors-light", PREFIX);
  });

  test("C3-SCR-036 power-off prompt in the message line with OK and Cancel", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl);
    await device.boot();
    await device.press("On/Off");
    await expect(device.screen().getByTestId("message-line")).toBeVisible();
    await device.advanceToMiddleOfSecond();
    await expectScreenshot(page, "power-off-prompt", PREFIX);
  });

  test("C3-SCR-047 HR field highlighted without a menu", async ({ page, serverControl }) => {
    const { device } = await openDevice(page, serverControl);
    await device.boot();
    await device.turnDial(HR_FIELD_DETENTS);
    await device.releaseFocus();
    await device.advanceToMiddleOfSecond();
    await expectScreenshot(page, "field-highlight", PREFIX);
  });

  test("C3-ECG-003 monitoring view with every sensor in the dark palette", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startMonitoring(opened);
    for (const field of ["parameter1", "parameter2", "parameter3", "parameter5"]) {
      await expect(opened.device.parameterField(field).getByTestId("no-value-bars")).toHaveCount(0);
    }
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "monitoring-sinus", PREFIX);
  });

  test("C3-ECG-019 lead-off: electrode R loose, the no-signal line on the auto lead and the pulse as source", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startMonitoring(opened);
    await opened.instructor.command({
      type: "setAttachment",
      attachment: "ecgLeads",
      value: { set: "limb5", off: ["RA"] },
    });
    await opened.device.advance(LEAD_OFF_TEXT_MS);
    await expect(opened.device.screen().getByText("ECG electrode R loose")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "ecg-lead-off", PREFIX);
  });

  test("C3-ECG-026 ECG curve context menu of curve field 2 with its rows", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startMonitoring(opened);
    await opened.device.turnDial(CURVE2_DETENTS);
    await opened.device.pressDial();
    await expect(opened.device.screen().getByTestId("context-menu")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "ecg-curve-menu", PREFIX);
  });

  test("C3-SPO-004 the oximeter calibrates: hourglass, bars and Oxi: Calibrating", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await opened.device.boot();
    await attachEcg(opened.instructor);
    await attachSensors(opened.instructor, false);
    await expectAttached(opened.device, false);
    await opened.device.advance(CALIBRATING_AFTER_MS);
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "spo2-calibrating", PREFIX);
  });

  test("C3-CO2-001 CO2 without a sensor: No Sensor in the curve and the field", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startMonitoring(opened, false);
    await expect(opened.device.screen().getByText("CO2 No Sensor")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "co2-no-sensor", PREFIX);
  });

  test("C3-ECG-028 HR parameter context menu with its greyed alarm rows", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startMonitoring(opened);
    await opened.device.turnDial(HR_FIELD_DETENTS);
    await opened.device.pressDial();
    await expect(opened.device.screen().getByTestId("context-menu")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "context-menu", PREFIX);
  });

  test("C3-ECG-024 QRS softkey menu with the volume 4 applied", async ({ page, serverControl }) => {
    const opened = await openDevice(page, serverControl);
    await startMonitoring(opened);
    for (let press = 0; press < QRS_MENU_PRESSES; press += 1) {
      await opened.device.press("Softkey 1");
    }
    await expect(opened.device.screen().getByTestId("softkey-menu")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "softkey-menu", PREFIX);
  });

  test("C3-NBP-009 NIBP user interface with the cuff bar half way down the deflation", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startNibpScene(opened);
    await opened.device.press("Softkey 6");
    await opened.device.advance(MID_DEFLATION_AFTER_START_MS);
    await expect(opened.device.nibpInterface().getByTestId("nibp-bar")).toBeAttached();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "nibp-measuring", PREFIX);
  });

  test("C3-NBP-014 NIBP result in the interval mode with the countdown and the clock symbol", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startNibpScene(opened);
    await selectNeonate(opened.device);
    await opened.device.press("Softkey 4");
    await opened.device.press("Softkey 6");
    await opened.device.advance(NEONATE_RESULT_AND_LOCKOUT_MS);
    await expect(
      opened.device.nibpInterface().getByText("123 / 83", { exact: true }),
    ).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "nibp-result", PREFIX);
  });

  test("C3-NBP-022 NIBP failure armed by the instructor: dashes, the text of the kind and the lockout", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startNibpScene(opened);
    await opened.instructor.command({
      type: "setNextNibpFailure",
      deviceInstanceId: joinedDeviceId(opened.instructor),
      kind: "motion",
    });
    await selectNeonate(opened.device);
    await opened.device.press("Softkey 6");
    await opened.device.advance(NEONATE_RESULT_MS);
    await expect(opened.device.screen().getByText("NIBP noisy/erratic signal")).toBeVisible();
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await expectScreenshot(page, "nibp-failed", PREFIX);
  });

  test("C3-OPT-028 C3-OPT-030 SC-202 main menu with the Signals submenu open beside it", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startMonitoring(opened);
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await opened.device.pressDial();
    await opened.device.turnDial(SIGNALS_DETENTS);
    await opened.device.pressDial();
    await expect(opened.device.mainMenu()).toBeVisible();
    await expect(opened.device.subMenu()).toBeVisible();
    await opened.device.releaseFocus();
    await expectScreenshot(page, "main-menu", PREFIX);
  });

  test("C3-OPT-001 SC-220 Not Implemented notice over the monitoring view after a short Event press", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startMonitoring(opened);
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await opened.device.press("Event");
    await expect(opened.device.messageLine().getByText("Not Implemented")).toBeVisible();
    await opened.device.releaseFocus();
    await expectScreenshot(page, "not-implemented-notice", PREFIX);
  });

  test("C3-OPT-020 SC-221 Not Implemented notice over the instruction line of manual mode", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startManualScene(opened);
    await opened.device.releaseFocus();
    await opened.device.advanceToQuietFrame();
    await opened.device.press("Event");
    await expect(opened.device.messageLine().getByText("Not Implemented")).toBeVisible();
    await expect(opened.device.instructionLine()).toHaveCount(0);
    await opened.device.releaseFocus();
    await expectScreenshot(page, "not-implemented-notice-therapy", PREFIX);
  });

  test("SC-238 C3-TX-003 C3-TX-004 the destination dialog of Send with the default destination highlighted", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, TX_PROFILE);
    await measuredEcg12(opened);
    await opened.device.press("Softkey 4");
    await expect(opened.device.ecg12DestinationDialog()).toBeVisible();
    await expect(opened.device.ecg12DestinationRows()).toHaveCount(2);
    await shootTransmission(opened, "ecg12-destination-dialog");
  });

  test("SC-239 C3-TX-007 C3-TX-008 connecting: the dimmed symbol in the telemetry area", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, TX_PROFILE);
    await measuredEcg12(opened);
    await opened.device.press("Softkey 4");
    await opened.device.press("Softkey 6");
    await opened.device.advance(TX_CONNECTING_SHOT_MS);
    await expect(opened.device.transmissionSymbol()).toHaveAttribute("data-phase", "connecting");
    await shootTransmission(opened, "ecg12-transmission-connecting");
  });

  test("SC-240 C3-TX-007 C3-TX-008 sending: the solid symbol with the arrow mark", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, TX_PROFILE);
    await measuredEcg12(opened);
    await opened.device.press("Softkey 4");
    await opened.device.press("Softkey 6");
    await opened.device.advance(TX_SENDING_SHOT_MS);
    await expect(opened.device.transmissionSymbol()).toHaveAttribute("data-phase", "sending");
    await shootTransmission(opened, "ecg12-transmission-sending");
  });

  test("SC-241 C3-TX-009 succeeded: the tick and D-ECG transmission was successful", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, TX_PROFILE);
    await measuredEcg12(opened);
    await opened.device.press("Softkey 4");
    await opened.device.press("Softkey 6");
    await opened.device.advance(TX_RESULT_SHOT_MS);
    await expect(opened.device.transmissionSymbol()).toHaveAttribute("data-phase", "succeeded");
    await expect(
      opened.device.messageLine().getByText("D-ECG transmission was successful"),
    ).toBeVisible();
    await shootTransmission(opened, "ecg12-transmission-succeeded");
  });

  test("SC-242 C3-TX-012 Send while a transmission runs shows D-ECG transmission has failed", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, TX_PROFILE);
    await measuredEcg12(opened);
    await opened.device.press("Softkey 4");
    await opened.device.press("Softkey 6");
    await opened.device.advance(TX_CONNECTING_SHOT_MS);
    await opened.device.press("Softkey 4");
    await expect(
      opened.device.messageLine().getByText("D-ECG transmission has failed"),
    ).toBeVisible();
    await shootTransmission(opened, "ecg12-send-refused");
  });
});

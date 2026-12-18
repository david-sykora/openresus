import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { BOOT_MS, MANUAL_ENTRY_MS, MonitorC3Page } from "../pages/monitor-c3.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { joinC3, openDesk, startSession } from "../support/monitor-c3-journey-steps.js";
import {
  NEONATE_RESULT_MS,
  SINUS_RATE_BPM,
  attachEcg,
  openDevice,
  selectNeonate,
  startNibpScene,
} from "../support/monitor-c3-steps.js";
import { joinedDeviceId } from "../support/nibp-steps.js";

/** How long a device join and a following session:state may take. */
const JOIN_TIMEOUT_MS = 20_000;

/**
 * Page time after the On/Off press of each stage of the start-up sequence (C3-PWR-010): the first
 * flash of the operating status LED, the steady light, the jog-dial light, the splash screen, the
 * plain white screen, the drawing of the softkey line.
 */
const LED_FLASH_AT_MS = 900;
const LED_DARK_AT_MS = 1_300;
const LED_STEADY_AT_MS = 2_100;
const JOG_LIGHT_AT_MS = 3_100;
const SPLASH_AT_MS = 3_700;
const WHITE_SCREEN_AT_MS = 7_700;
const SOFTKEY_LINE_AT_MS = 12_000;

/** Page time the sensors need after the control panel attached them until every value shows (C3-ECG-018, C3-SPO-004, C3-CO2-002). */
const VALUES_SETTLE_MS = 16_000;

/** Detents of the jog dial from no highlight to the HR field: curve fields 1 to 4, then parameter field 1 (C3-SCR-046). */
const HR_FIELD_DETENTS = 5;

/** The time Monitor is held for the palette toggle (C3-CTL-018). */
const MONITOR_HOLD_MS = 3_000;

/** Time the softkey context menu stays open after the last press (C3-SCR-059). */
const SOFTKEY_MENU_TIMEOUT_MS = 3_000;

/** Time the shutdown image shows (C3-PWR-026). */
const SHUTDOWN_IMAGE_MS = 6_000;

/** The length of the access code (C3-SET-122 code `0000`). */
const CODE_LENGTH = 4;

/** The value of the CO2 field of the patient of the journeys, in mmHg. */
const CO2_VALUE = "38";

/** The value of the SpO2 field of the patient of the journeys, in %. */
const SPO2_VALUE = "98";

/** Advances the page clock to a time after the On/Off press, given the time that has passed already. */
async function advanceTo(device: MonitorC3Page, atMs: number, passedMs: number): Promise<number> {
  await device.advance(atMs - passedMs);
  return atMs;
}

/** What the monitoring view of the factory profile shows before a sensor is attached (C3-SET-136..139). */
async function expectFactoryLimits(device: MonitorC3Page): Promise<void> {
  await expect(device.parameterField("parameter1")).toContainText(/120.*50/u);
  await expect(device.parameterField("parameter2")).toContainText("90");
  await expect(device.parameterField("parameter3")).toContainText(/120.*50/u);
  await expect(device.parameterField("parameter5")).toContainText(/50.*30/u);
}

test.describe("MonitorC3 shell from the control panel to the power-off prompt", () => {
  test("MP-09 Training setup names the link of the training, and the MonitorC3 joins through its model link", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl, false);
    await new ControlPanelPage(page).openSetup(
      started.created.sessionId,
      started.created.instructorToken,
    );
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();

    // The link opens the picker of the training; the participant chooses the model there (MP-09).
    await expect(preparation.connectHeading()).toBeVisible();
    await expect(preparation.link()).toHaveAttribute("href", /\/d\/[A-Z0-9]{6}$/u);

    const devicePage = await page.context().newPage();
    const device = new MonitorC3Page(devicePage);
    await device.open(started.created.sessionCode);
    await expect(page.getByText("connected", { exact: true })).toHaveCount(1, {
      timeout: JOIN_TIMEOUT_MS,
    });
    await expect.poll(() => started.instructor.deviceInstanceId()).toBeDefined();
    expect(started.instructor.joinedDevices().map((joined) => joined.deviceId)).toEqual([
      "monitor-c3",
    ]);
    await expect(device.screen()).toHaveAttribute("data-screen", "dark");
  });

  test("C3-PWR-001 C3-PWR-010 C3-PWR-011 C3-PWR-015 C3-SET-150 C3-SET-023 C3-SET-140 C3-SET-141 C3-SET-142 C3-SET-146 C3-SET-147 C3-SET-136 C3-SET-137 C3-SET-138 C3-SET-139 power on runs the start-up sequence and the factory profile shows", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl);
    await expect(device.screen()).toHaveAttribute("data-screen", "dark");
    await expect(device.led("operating")).toHaveAttribute("data-lit", "false");
    await device.unlockAudio();
    await device.press("On/Off");

    let passed = 0;
    passed = await advanceTo(device, LED_FLASH_AT_MS, passed);
    await expect(device.led("operating")).toHaveAttribute("data-lit", "true");
    passed = await advanceTo(device, LED_DARK_AT_MS, passed);
    await expect(device.led("operating")).toHaveAttribute("data-lit", "false");
    passed = await advanceTo(device, LED_STEADY_AT_MS, passed);
    await expect(device.led("operating")).toHaveAttribute("data-lit", "true");
    await expect(device.screen()).toHaveAttribute("data-screen", "dark");
    passed = await advanceTo(device, JOG_LIGHT_AT_MS, passed);
    await expect(device.led("jogdial")).toHaveAttribute("data-lit", "true");
    passed = await advanceTo(device, SPLASH_AT_MS, passed);
    await expect(device.led("jogdial")).toHaveAttribute("data-lit", "false");
    await expect(device.screen()).toHaveAttribute("data-screen", "splash");
    await expect(device.screen().getByText("Starting System")).toBeVisible();
    await expect(device.screen().getByText("Performing Self-Test...")).toBeVisible();
    passed = await advanceTo(device, WHITE_SCREEN_AT_MS, passed);
    await expect(device.screen()).toHaveAttribute("data-screen", "blank");
    passed = await advanceTo(device, SOFTKEY_LINE_AT_MS, passed);
    await expect(device.screen()).toHaveAttribute("data-screen", "drawing");

    await device.advance(BOOT_MS - passed);
    await expect(device.screen()).toHaveAttribute("data-screen", "home");
    expect(await device.paletteBackground()).toBe("#000000");
    await expect(device.statusLine()).toContainText("570 min");
    await expect(device.led("power")).toHaveAttribute("data-lit", "false");
    await expect(device.screen().getByTestId("technical-text")).toHaveCount(0);
    await expectFactoryLimits(device);
  });

  test("C3-ECG-018 C3-SPO-004 C3-CO2-002 the trainer attaches the sensors on the desk and the device shows ECG, SpO2 and CO2", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    const opened = await joinC3(page, started);
    await opened.device.boot();
    await attachEcg(started.instructor);
    const desk = await openDesk(page, started);
    await desk.sensor("spo2").click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await desk.sensor("capnography").click();
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(opened.device.screen().getByText("IIauto", { exact: true })).toBeVisible();
    await expect(opened.device.screen().getByText("Oxi: Calibrating")).toBeVisible();
    await expect(opened.device.screen().getByText("CO2 No Sensor")).toHaveCount(0);

    await opened.device.advance(VALUES_SETTLE_MS);
    await expect(opened.device.parameterField("parameter1")).toContainText(String(SINUS_RATE_BPM));
    await expect(opened.device.parameterField("parameter2")).toContainText(SPO2_VALUE);
    await expect(opened.device.parameterField("parameter5")).toContainText(CO2_VALUE);
  });

  test("C3-ECG-028 C3-ECG-024 C3-ECG-025 C3-ECG-023 C3-SCR-059 a parameter context menu with greyed alarm rows, and the QRS tone menu", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDevice(page, serverControl);
    await device.boot();
    await attachEcg(instructor);
    await expect(device.screen().getByText("IIauto", { exact: true })).toBeVisible();

    await device.turnDial(HR_FIELD_DETENTS);
    await device.pressDial();
    await expect(device.contextMenu()).toBeVisible();
    const rows = device.contextMenu().getByTestId("menu-row");
    await expect(rows).toHaveCount(4);
    await expect(device.contextMenu()).toContainText("Alarm ON");
    await expect(device.contextMenu()).toContainText("VT/VF alarm ON");
    await expect(rows.nth(0)).toHaveAttribute("data-greyed", "false");
    for (const alarmRow of [1, 2, 3]) {
      await expect(rows.nth(alarmRow)).toHaveAttribute("data-greyed", "true");
    }
    await device.press("Back");
    await expect(device.contextMenu()).toHaveCount(0);

    await expect(device.speaker()).toHaveAttribute("data-level", "crossed");
    await device.press("Softkey 1");
    await expect(device.softkeyMenu()).toBeVisible();
    await expect(device.softkeyMenu().getByTestId("menu-row")).toHaveCount(5);
    await device.press("Softkey 1");
    await expect(device.speaker()).toHaveAttribute("data-level", "plain");
    await device.advance(SOFTKEY_MENU_TIMEOUT_MS + 100);
    await expect(device.softkeyMenu()).toHaveCount(0);
    await expect(device.speaker()).toHaveAttribute("data-level", "plain");
  });

  test("C3-OPT-001 C3-OPT-028 C3-OPT-030 the main menu opens with a jog press and its leaves show the Not Implemented notice", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl);
    await device.boot();
    await device.pressDial();
    await expect(device.mainMenu()).toBeVisible();
    await device.turnDial(1);
    await device.pressDial();
    await expect(device.subMenu()).toBeVisible();
    await device.press("Event");
    await expect(device.messageLine().getByText("Not Implemented")).toBeVisible();
  });

  test("C3-NBP-009 C3-NBP-014 NIBP with a result: the measurement ends with 123/83 and the device reports it", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl);
    await startNibpScene(opened);
    await selectNeonate(opened.device);
    await opened.device.press("Softkey 6");
    await opened.device.advance(NEONATE_RESULT_MS);
    await expect(
      opened.device.nibpInterface().getByText("123 / 83", { exact: true }),
    ).toBeVisible();
    await expect(opened.device.parameterField("parameter4")).toContainText("123/83");
    await expect
      .poll(() => opened.instructor.eventsOfType("nibpMeasured").at(-1)?.payload)
      .toMatchObject({ systolic: 123, diastolic: 83 });
  });

  test("C3-NBP-022 NIBP with an instructor failure: the text of the kind shows and the device reports the failure", async ({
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
    await expect
      .poll(() => opened.instructor.eventsOfType("nibpFailed").at(-1)?.payload)
      .toMatchObject({ kind: "motion" });
  });

  test("C3-CTL-018 C3-SET-023 C3-PWR-022 C3-PWR-023 C3-PWR-026 C3-PWR-007 Monitor held 3 s toggles the palette, On/Off asks Power off? and OK shuts the device down", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openDevice(page, serverControl);
    await device.boot();
    expect(await device.paletteBackground()).toBe("#000000");
    await device.hold("Monitor", MONITOR_HOLD_MS);
    expect(await device.paletteBackground()).toBe("#FFFFFF");
    await device.hold("Monitor", MONITOR_HOLD_MS);
    expect(await device.paletteBackground()).toBe("#000000");

    await device.press("On/Off");
    await expect(device.messageLine().getByText("Power off?")).toBeVisible();
    await expect(device.screen().getByTestId("softkey-line")).toContainText("OK");
    await expect(device.screen().getByTestId("softkey-line")).toContainText("Cancel");
    await device.press("Softkey 7");
    await expect(device.messageLine()).toHaveCount(0);
    await expect(device.screen()).toHaveAttribute("data-screen", "home");

    await device.press("On/Off");
    await expect(device.messageLine().getByText("Power off?")).toBeVisible();
    await device.press("Softkey 4");
    await expect(device.screen()).toHaveAttribute("data-screen", "shutdown");
    await expect(device.screen().getByText("Shutdown...")).toBeVisible();
    await expect(device.led("operating")).toHaveAttribute("data-lit", "true");
    await device.advance(SHUTDOWN_IMAGE_MS + 100);
    await expect(device.screen()).toHaveAttribute("data-screen", "dark");
    await expect(device.led("operating")).toHaveAttribute("data-lit", "false");
    await expect
      .poll(() => instructor.eventsOfType("powerChanged").map((entry) => entry.payload.on))
      .toEqual([true, false]);
  });

  test("C3-SET-151 C3-PWR-081 C3-PWR-082 C3-PWR-085 C3-PWR-086 C3-PWR-087 the aed-training profile asks for the access code before manual mode: a wrong code is refused, the right code enters manual mode", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openDevice(page, serverControl, "aed-training");
    await device.bootInAed();
    await device.press("Manual");
    await expect(device.messageLine()).toContainText("Enter code");
    await expect(device.screen().getByTestId("softkey-line")).toContainText("Cancel");

    // 1111 is refused, `Yes` asks for the code again, 0000 is the code of the profile.
    for (let digit = 0; digit < CODE_LENGTH; digit += 1) {
      await device.press("Softkey 2");
    }
    await expect(device.messageLine()).toContainText("Code invalid - Retry?");
    await device.press("Softkey 3");
    await expect(device.messageLine()).toContainText("Enter code");
    for (let digit = 0; digit < CODE_LENGTH; digit += 1) {
      await device.press("Softkey 1");
    }
    await device.advance(MANUAL_ENTRY_MS);
    await expect(device.therapyPanel()).toBeVisible();
    await expect(device.screen().getByText("Manual", { exact: true })).toBeVisible();
  });
});
